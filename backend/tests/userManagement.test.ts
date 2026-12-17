/**
 * userManagement.test.ts
 *
 * Automated tests for Administrative User Management:
 *  - Listing users (GET /api/admin/users and GET /api/users)
 *  - Creating ISSUER and VERIFIER users (POST /api/admin/users)
 *  - Role restriction (cannot create ADMIN via API)
 *  - Duplicate username / email handling (HTTP 409)
 *  - Validation: username, email format, password strength (HTTP 400)
 *  - RBAC: non-admin users rejected with HTTP 403, unauthenticated with HTTP 401
 *  - Status update (PATCH /api/admin/users/:id/status)
 *  - Self-deactivation prevention
 *  - Deactivated user login rejection (HTTP 401)
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createApp } from "../src/app.js";
import { initializeDatabase, closeDatabase, getDb } from "../src/database/db.js";
import { createUser } from "../src/services/auth/authService.js";
import { signToken } from "../src/services/auth/jwtService.js";
import type { User } from "../src/types/auth.js";

describe("User Management API (Admin & RBAC)", () => {
  let server: http.Server;
  let baseUrl: string;
  let adminUser: User;
  let issuerUser: User;
  let verifierUser: User;
  let adminToken: string;
  let issuerToken: string;
  let verifierToken: string;

  before(async () => {
    process.env["JWT_SECRET"] =
      "test-jwt-secret-key-at-least-32-chars-long-for-testing!!";

    // Isolated in-memory database for testing
    initializeDatabase(":memory:");

    // Create test accounts
    adminUser = await createUser({
      username: "super_admin",
      email: "admin@test.local",
      password: "SuperAdminPassword123!",
      role: "ADMIN",
    });

    issuerUser = await createUser({
      username: "existing_issuer",
      email: "issuer@test.local",
      password: "IssuerPassword123!",
      role: "ISSUER",
    });

    verifierUser = await createUser({
      username: "existing_verifier",
      email: "verifier@test.local",
      password: "VerifierPassword123!",
      role: "VERIFIER",
    });

    adminToken = signToken({
      sub: adminUser.id,
      username: adminUser.username,
      role: adminUser.role,
    });

    issuerToken = signToken({
      sub: issuerUser.id,
      username: issuerUser.username,
      role: issuerUser.role,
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

  // ── 1. Listing Users ────────────────────────────────────────────────────────

  it("ADMIN can list all users via GET /api/admin/users", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { users: User[]; total: number } };
    assert.strictEqual(body.success, true);
    assert.ok(Array.isArray(body.data.users));
    assert.strictEqual(body.data.total >= 3, true);

    // Verify passwords or hashes are NEVER exposed
    for (const u of body.data.users) {
      assert.strictEqual((u as Record<string, unknown>)["password_hash"], undefined);
      assert.strictEqual((u as Record<string, unknown>)["passwordHash"], undefined);
      assert.strictEqual((u as Record<string, unknown>)["password"], undefined);
    }
  });

  it("ADMIN can list users via aliased GET /api/users", async () => {
    const res = await fetch(`${baseUrl}/api/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { users: User[] } };
    assert.strictEqual(body.success, true);
    assert.ok(body.data.users.length >= 3);
  });

  it("ISSUER cannot list users (403 Forbidden)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${issuerToken}` },
    });
    assert.strictEqual(res.status, 403);
  });

  it("VERIFIER cannot list users (403 Forbidden)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${verifierToken}` },
    });
    assert.strictEqual(res.status, 403);
  });

  it("Unauthenticated request to list users is rejected (401 Unauthorized)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`);
    assert.strictEqual(res.status, 401);
  });

  // ── 2. Creating Users ───────────────────────────────────────────────────────

  it("ADMIN can create a new ISSUER user", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "new_university_issuer",
        email: "uni@domain.edu",
        password: "StrongPassword123!",
        role: "ISSUER",
      }),
    });
    assert.strictEqual(res.status, 201);
    const body = (await res.json()) as { success: boolean; data: { user: User } };
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.user.username, "new_university_issuer");
    assert.strictEqual(body.data.user.role, "ISSUER");
    assert.strictEqual(body.data.user.email, "uni@domain.edu");
    assert.strictEqual(body.data.user.isActive, true);
  });

  it("ADMIN can create a new VERIFIER user without email", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "new_company_verifier",
        password: "StrongPassword123!",
        role: "VERIFIER",
      }),
    });
    assert.strictEqual(res.status, 201);
    const body = (await res.json()) as { success: boolean; data: { user: User } };
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.user.username, "new_company_verifier");
    assert.strictEqual(body.data.user.role, "VERIFIER");
    assert.strictEqual(body.data.user.email, null);
  });

  it("ADMIN cannot create an ADMIN user via API (400 Bad Request)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "fake_admin",
        password: "StrongPassword123!",
        role: "ADMIN",
      }),
    });
    assert.strictEqual(res.status, 400);
    const body = (await res.json()) as { success: boolean; error: { message: string } };
    assert.strictEqual(body.success, false);
    assert.match(body.error.message, /ISSUER.*VERIFIER/i);
  });

  it("Rejects duplicate username with 409 Conflict", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "existing_issuer",
        password: "StrongPassword123!",
        role: "ISSUER",
      }),
    });
    assert.strictEqual(res.status, 409);
    const body = (await res.json()) as { success: boolean; error: { message: string } };
    assert.match(body.error.message, /already taken/i);
  });

  it("Rejects duplicate email with 409 Conflict", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "distinct_username",
        email: "issuer@test.local", // already taken by existing_issuer
        password: "StrongPassword123!",
        role: "ISSUER",
      }),
    });
    assert.strictEqual(res.status, 409);
    const body = (await res.json()) as { success: boolean; error: { message: string } };
    assert.match(body.error.message, /already registered/i);
  });

  it("Rejects password shorter than 8 characters (400 Bad Request)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "short_pw_user",
        password: "short",
        role: "VERIFIER",
      }),
    });
    assert.strictEqual(res.status, 400);
  });

  it("Rejects invalid email format (400 Bad Request)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "invalid_email_user",
        email: "not-an-email",
        password: "ValidPassword123!",
        role: "VERIFIER",
      }),
    });
    assert.strictEqual(res.status, 400);
  });

  it("Non-admin cannot create users (403 Forbidden)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${issuerToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: "should_fail",
        password: "ValidPassword123!",
        role: "VERIFIER",
      }),
    });
    assert.strictEqual(res.status, 403);
  });

  // ── 3. Updating User Status ─────────────────────────────────────────────────

  it("ADMIN can deactivate a user account", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users/${verifierUser.id}/status`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ isActive: false }),
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { user: User } };
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.user.isActive, false);

    // Deactivated user cannot log in
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: verifierUser.username,
        password: "VerifierPassword123!",
      }),
    });
    assert.strictEqual(loginRes.status, 401);
  });

  it("ADMIN can re-activate a user account", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users/${verifierUser.id}/status`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ isActive: true }),
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { user: User } };
    assert.strictEqual(body.data.user.isActive, true);

    // Re-activated user CAN log in
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: verifierUser.username,
        password: "VerifierPassword123!",
      }),
    });
    assert.strictEqual(loginRes.status, 200);
  });

  it("ADMIN cannot deactivate own account (400 Bad Request)", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users/${adminUser.id}/status`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ isActive: false }),
    });
    assert.strictEqual(res.status, 400);
    const body = (await res.json()) as { success: boolean; error: { message: string } };
    assert.match(body.error.message, /cannot deactivate their own account/i);
  });
});
