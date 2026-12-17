/**
 * activity.test.ts
 *
 * Automated tests for Activity Feed & Verification Logs API:
 *  - GET /api/activity
 *  - GET /api/verification-logs
 *  - Role-based scoping (ADMIN, ISSUER, VERIFIER)
 *  - Unauthenticated access rejection (HTTP 401)
 *  - Audit log content integrity
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../src/app.js";
import { initializeDatabase, closeDatabase, getDb } from "../src/database/db.js";
import { createUser } from "../src/services/auth/authService.js";
import { signToken } from "../src/services/auth/jwtService.js";
import { recordVerificationLog } from "../src/services/certificateService.js";
import type { User, ActivityItem, VerificationLog } from "../src/types/auth.js";

describe("Activity & Verification Logs API", () => {
  let server: http.Server;
  let baseUrl: string;
  let adminUser: User;
  let issuerUser: User;
  let otherIssuer: User;
  let verifierUser: User;
  let adminToken: string;
  let issuerToken: string;
  let verifierToken: string;

  before(async () => {
    process.env["JWT_SECRET"] =
      "test-jwt-secret-key-at-least-32-chars-long-for-testing!!";

    const db = initializeDatabase(":memory:");

    // 1. Create test users
    adminUser = await createUser({
      username: "activity_admin",
      password: "AdminPassword123!",
      role: "ADMIN",
    });

    issuerUser = await createUser({
      username: "activity_issuer_1",
      password: "IssuerPassword123!",
      role: "ISSUER",
    });

    otherIssuer = await createUser({
      username: "activity_issuer_2",
      password: "IssuerPassword123!",
      role: "ISSUER",
    });

    verifierUser = await createUser({
      username: "activity_verifier",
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

    // 2. Populate certificates table
    const now = new Date().toISOString();
    const earlier = new Date(Date.now() - 60000).toISOString();

    // Certificate 1: issued by issuerUser, Active
    db.prepare(`
      INSERT INTO certificates (
        certificate_id, original_filename, stored_filename, mime_type, file_size_bytes,
        sha256_hex, issuer_address, issuer_user_id, tx_hash, block_number,
        is_revoked, registered_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      "CERT-ACT-001",
      "cert1.pdf",
      "cert1-stored.pdf",
      "application/pdf",
      1024,
      "0x1111111111111111111111111111111111111111111111111111111111111111",
      "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
      issuerUser.id,
      "0xaaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111",
      1,
      earlier,
      earlier,
      earlier
    );

    // Certificate 2: issued by otherIssuer, Revoked
    db.prepare(`
      INSERT INTO certificates (
        certificate_id, original_filename, stored_filename, mime_type, file_size_bytes,
        sha256_hex, issuer_address, issuer_user_id, tx_hash, block_number,
        is_revoked, registered_at, revoked_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
    `).run(
      "CERT-ACT-002",
      "cert2.pdf",
      "cert2-stored.pdf",
      "application/pdf",
      2048,
      "0x2222222222222222222222222222222222222222222222222222222222222222",
      "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
      otherIssuer.id,
      "0xbbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222",
      2,
      earlier,
      now,
      earlier,
      now
    );

    // 3. Populate verification logs
    recordVerificationLog({
      certificateId: "CERT-ACT-001",
      outcome: "VALID",
      submittedHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
      requestedByUserId: verifierUser.id,
      requestIp: "127.0.0.1",
    });

    recordVerificationLog({
      certificateId: "CERT-ACT-002",
      outcome: "REVOKED",
      submittedHash: "0x2222222222222222222222222222222222222222222222222222222222222222",
      requestedByUserId: verifierUser.id,
      requestIp: "127.0.0.1",
    });

    recordVerificationLog({
      certificateId: "CERT-FAKE-999",
      outcome: "NOT_FOUND",
      submittedHash: "0x9999999999999999999999999999999999999999999999999999999999999999",
      requestedByUserId: adminUser.id,
      requestIp: "127.0.0.1",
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

  // ── Activity Feed Tests ───────────────────────────────────────────────────

  it("ADMIN gets full system activity from GET /api/activity", async () => {
    const res = await fetch(`${baseUrl}/api/activity`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { activity: ActivityItem[]; total: number } };
    assert.strictEqual(body.success, true);
    assert.ok(body.data.total >= 5); // 2 registrations + 1 revocation + 3 verifications

    const types = new Set(body.data.activity.map((a) => a.type));
    assert.ok(types.has("REGISTRATION"));
    assert.ok(types.has("REVOCATION"));
    assert.ok(types.has("VERIFICATION"));
  });

  it("ISSUER gets activity scoped to own certificates from GET /api/activity", async () => {
    const res = await fetch(`${baseUrl}/api/activity`, {
      headers: { Authorization: `Bearer ${issuerToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { activity: ActivityItem[] } };
    assert.strictEqual(body.success, true);

    // issuer 1 should see CERT-ACT-001 (own) and its verification, but NOT CERT-ACT-002 (other issuer's revocation)
    for (const item of body.data.activity) {
      if (item.type === "REVOCATION") {
        assert.notStrictEqual(item.certificateId, "CERT-ACT-002");
      }
    }
  });

  it("VERIFIER sees only verification attempts in GET /api/activity", async () => {
    const res = await fetch(`${baseUrl}/api/activity`, {
      headers: { Authorization: `Bearer ${verifierToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { activity: ActivityItem[] } };
    assert.strictEqual(body.success, true);

    for (const item of body.data.activity) {
      assert.strictEqual(item.type, "VERIFICATION");
      assert.strictEqual(item.user?.id, verifierUser.id);
    }
  });

  it("Unauthenticated GET /api/activity is rejected (401)", async () => {
    const res = await fetch(`${baseUrl}/api/activity`);
    assert.strictEqual(res.status, 401);
  });

  // ── Verification Logs Tests ───────────────────────────────────────────────

  it("ADMIN gets all verification logs from GET /api/verification-logs", async () => {
    const res = await fetch(`${baseUrl}/api/verification-logs`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { logs: VerificationLog[]; total: number } };
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.total, 3);
  });

  it("VERIFIER gets only own verification logs from GET /api/verification-logs", async () => {
    const res = await fetch(`${baseUrl}/api/verification-logs`, {
      headers: { Authorization: `Bearer ${verifierToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { logs: VerificationLog[]; total: number } };
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.total, 2);

    for (const log of body.data.logs) {
      assert.strictEqual(log.requestedByUserId, verifierUser.id);
    }
  });

  it("Supports filtering verification logs by certificateId", async () => {
    const res = await fetch(`${baseUrl}/api/verification-logs?certificateId=CERT-ACT-001`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = (await res.json()) as { success: boolean; data: { logs: VerificationLog[]; total: number } };
    assert.strictEqual(body.data.total, 1);
    assert.strictEqual(body.data.logs[0].certificateId, "CERT-ACT-001");
    assert.strictEqual(body.data.logs[0].outcome, "VALID");
  });
});
