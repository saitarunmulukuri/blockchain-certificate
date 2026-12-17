/**
 * issuerManagementFeature.test.ts
 *
 * Dedicated test suite verifying all aspects of the Issuer Management feature:
 *  1. Admin lists users and receives certificateCount per user.
 *  2. Admin creates a new ISSUER user with username, email, password.
 *  3. Duplicate username and email are rejected with HTTP 409.
 *  4. Newly created issuer can successfully log in and receive role="ISSUER".
 *  5. RBAC boundary: Non-admin (ISSUER, VERIFIER) cannot access /api/admin/users (HTTP 403).
 *  6. Unauthenticated requests to /api/admin/users return HTTP 401.
 *  7. Admin deactivates issuer account -> deactivated issuer cannot log in (HTTP 401).
 *  8. Admin re-activates issuer account -> issuer can log in again (HTTP 200).
 *  9. Querying certificates by issuer_user_id works for the View Details workflow.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../src/app.js";
import { initializeDatabase, closeDatabase, getDb } from "../src/database/db.js";
import { createUser } from "../src/services/auth/authService.js";
import { signToken } from "../src/services/auth/jwtService.js";
import type { User } from "../src/types/auth.js";

describe("Issuer Management Feature Verification", () => {
  let server: http.Server;
  let baseUrl: string;
  let adminUser: User;
  let adminToken: string;
  let verifierUser: User;
  let verifierToken: string;

  before(async () => {
    process.env["JWT_SECRET"] = "test-secret-for-issuer-management-feature-32chars!";

    // In-memory test database
    initializeDatabase(":memory:");

    // Create admin account
    adminUser = await createUser({
      username: "admin_tester",
      email: "admin@test.local",
      password: "AdminPassword123!",
      role: "ADMIN",
    });

    adminToken = signToken({
      sub: adminUser.id,
      username: adminUser.username,
      role: adminUser.role,
    });

    // Create verifier account for RBAC boundary testing
    verifierUser = await createUser({
      username: "verifier_tester",
      email: "verifier@test.local",
      password: "VerifierPassword123!",
      role: "VERIFIER",
    });

    verifierToken = signToken({
      sub: verifierUser.id,
      username: verifierUser.username,
      role: verifierUser.role,
    });

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as import("node:net").AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(() => {
    server.close();
    closeDatabase();
  });

  // ── 1. List Users & Certificate Count ─────────────────────────────────────
  it("Admin can list users and each user has an accurate certificateCount", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { users: User[]; total: number } };
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data.users));
    assert.ok(body.data.users.length >= 2);

    for (const u of body.data.users) {
      assert.ok(typeof u.certificateCount === "number", `Expected certificateCount number on user ${u.username}`);
      assert.ok(u.certificateCount >= 0);
      assert.equal((u as any).password_hash, undefined, "Password hash must not be exposed");
      assert.equal((u as any).passwordHash, undefined, "Password hash must not be exposed");
    }
  });

  // ── 2. Create Issuer Account ──────────────────────────────────────────────
  let newIssuerId: number;
  it("Admin can create a new ISSUER account with username, email, and password", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: "mit_registrar",
        email: "registrar@mit.edu",
        password: "MitSecurePassword2026!",
        role: "ISSUER",
      }),
    });

    assert.equal(res.status, 201);
    const body = (await res.json()) as { success: boolean; data: { user: User } };
    assert.equal(body.success, true);
    assert.equal(body.data.user.username, "mit_registrar");
    assert.equal(body.data.user.email, "registrar@mit.edu");
    assert.equal(body.data.user.role, "ISSUER");
    assert.equal(body.data.user.isActive, true);
    newIssuerId = body.data.user.id;
  });

  // ── 3. Duplicate Prevention ───────────────────────────────────────────────
  it("Rejects duplicate username and duplicate email with HTTP 409", async () => {
    // Duplicate username
    const res1 = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: "mit_registrar",
        email: "another@mit.edu",
        password: "AnotherPassword123!",
        role: "ISSUER",
      }),
    });
    assert.equal(res1.status, 409);

    // Duplicate email
    const res2 = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: "other_registrar",
        email: "registrar@mit.edu",
        password: "AnotherPassword123!",
        role: "ISSUER",
      }),
    });
    assert.equal(res2.status, 409);
  });

  // ── 4. Newly Created Issuer Can Log In ────────────────────────────────────
  let newIssuerToken: string;
  it("Newly created issuer can log in with credentials and receive ISSUER role", async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "mit_registrar",
        password: "MitSecurePassword2026!",
      }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { token: string; user: User } };
    assert.equal(body.success, true);
    assert.equal(body.data.user.username, "mit_registrar");
    assert.equal(body.data.user.role, "ISSUER");
    assert.ok(typeof body.data.token === "string");
    newIssuerToken = body.data.token;
  });

  // ── 5. RBAC Enforcement on Issuer Management ──────────────────────────────
  it("ISSUER cannot access /api/admin/users (HTTP 403)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${newIssuerToken}` },
    });
    assert.equal(res.status, 403);
  });

  it("VERIFIER cannot access /api/admin/users (HTTP 403)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${verifierToken}` },
    });
    assert.equal(res.status, 403);
  });

  it("Unauthenticated request cannot access /api/admin/users (HTTP 401)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`);
    assert.equal(res.status, 401);
  });

  // ── 6. Activate / Deactivate Workflow ────────────────────────────────────
  it("Admin can deactivate issuer; deactivated issuer cannot log in", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users/${newIssuerId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isActive: false }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { user: User } };
    assert.equal(body.success, true);
    assert.equal(body.data.user.isActive, false);

    // Deactivated issuer login fails with 401
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "mit_registrar",
        password: "MitSecurePassword2026!",
      }),
    });
    assert.equal(loginRes.status, 401);
  });

  it("Admin can re-activate issuer; re-activated issuer can log in again", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users/${newIssuerId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isActive: true }),
    });

    assert.equal(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { user: User } };
    assert.equal(body.success, true);
    assert.equal(body.data.user.isActive, true);

    // Re-activated issuer can log in now
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "mit_registrar",
        password: "MitSecurePassword2026!",
      }),
    });
    assert.equal(loginRes.status, 200);
  });

  // ── 7. Certificate Details Querying by Issuer User ID ──────────────────────
  it("GET /api/certificates?issuer_user_id filters certificates for the details modal", async () => {
    // Insert a test certificate associated with newIssuerId in SQLite
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO certificates (
        certificate_id, original_filename, stored_filename, mime_type, file_size_bytes,
        sha256_hex, issuer_address, issuer_user_id, tx_hash, block_number, is_revoked,
        registered_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      "CERT-MIT-001",
      "diploma.pdf",
      "stored_diploma.pdf",
      "application/pdf",
      1024,
      "0x" + "a".repeat(64),
      "0x1234567890123456789012345678901234567890",
      newIssuerId,
      "0x" + "b".repeat(64),
      100,
      now,
      now,
      now
    );

    // Query certificates for this issuer
    const res = await fetch(`${baseUrl}/api/certificates?issuer_user_id=${newIssuerId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: { certificates: Array<{ certificateId: string; issuerUserId: number }>; total: number };
    };
    assert.equal(body.success, true);
    assert.equal(body.data.total, 1);
    assert.equal(body.data.certificates[0].certificateId, "CERT-MIT-001");
    assert.equal(body.data.certificates[0].issuerUserId, newIssuerId);

    // Verify listUsers reflects the count (1)
    const usersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const usersBody = (await usersRes.json()) as { success: boolean; data: { users: User[] } };
    const mitUser = usersBody.data.users.find((u) => u.id === newIssuerId);
    assert.ok(mitUser);
    assert.equal(mitUser.certificateCount, 1);
  });
});
