/**
 * e2eLifecycle.test.ts
 *
 * End-to-End System Integration & Chain-Reset Lifecycle Test Suite
 *
 * Covers:
 *  1. Admin Login & Real User Management (Create ISSUER & VERIFIER)
 *  2. Role Restrictions & Authorization Boundaries
 *  3. Live Certificate Registration on Local Blockchain (SHA-256 + off-chain file)
 *  4. Live Certificate Verification (VALID, TAMPERED, NOT_FOUND)
 *  5. Live Certificate Revocation by Issuer (Authoritative Blockchain Update)
 *  6. Post-Revocation Verification (REVOKED)
 *  7. Audit Logs & System Activity (GET /api/activity & GET /api/verification-logs)
 *  8. Real Dashboard Statistics (GET /api/dashboard/stats)
 *  9. Ephemeral Local Chain Reset Handling (Section 38):
 *     Detects records not present on the active chain as NOT_ON_CURRENT_CHAIN
 *     and ensures blockchain remains authoritative.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { initializeDatabase, closeDatabase, getDb } from "../src/database/db.js";
import { createUser } from "../src/services/auth/authService.js";
import { signToken } from "../src/services/auth/jwtService.js";
import { initializeBlockchainService, getContract } from "../src/services/blockchain/blockchainService.js";
import { createApp } from "../src/app.js";

const TEST_SECRET = "test-jwt-secret-e2e-lifecycle-at-least-32-chars!!";
// Hardhat Account #0 private key
const OWNER_PK = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

async function isHardhatActive(): Promise<boolean> {
  try {
    const res = await fetch("http://127.0.0.1:8545", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "eth_blockNumber", params: [], id: 1 }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

describe("CNS Project 97 — End-to-End Lifecycle & Chain Reset Suite", () => {
  let server: http.Server;
  let baseUrl: string;

  let adminToken: string;
  let issuerToken: string;
  let verifierToken: string;

  let adminId: number;
  let issuerId: number;
  let verifierId: number;

  const sampleCertId = `CERT-E2E-LIVE-${Date.now()}`;
  const certContent = Buffer.from("Certificate of Academic Excellence - John Doe");
  const tamperedContent = Buffer.from("Certificate of Academic Excellence - Altered Name");

  before(async () => {
    process.env["JWT_SECRET"] = TEST_SECRET;
    process.env["OWNER_PRIVATE_KEY"] = OWNER_PK;

    // Check Hardhat connectivity
    const hardhatRunning = await isHardhatActive();
    if (!hardhatRunning) {
      throw new Error("Hardhat node must be running on port 8545 for the live E2E lifecycle test.");
    }

    initializeDatabase(":memory:");
    initializeBlockchainService();

    // Seed Admin
    const admin = await createUser({
      username: "sysadmin_e2e",
      email: "sysadmin@e2e.test",
      password: "SysAdmin1234!",
      role: "ADMIN",
    });
    adminId = admin.id;
    adminToken = signToken({ sub: admin.id, username: admin.username, role: admin.role });

    // Boot ephemeral server
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = http.createServer(app);
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    closeDatabase();
  });

  it("Step 1: Admin creates ISSUER and VERIFIER via User Management API", async () => {
    // Create ISSUER
    const resIssuer = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: "issuer_alice",
        email: "alice@university.edu",
        password: "IssuerAlice123!",
        role: "ISSUER",
      }),
    });
    assert.strictEqual(resIssuer.status, 201);
    const bodyIssuer = await resIssuer.json();
    assert.strictEqual(bodyIssuer.data.user.username, "issuer_alice");
    assert.strictEqual(bodyIssuer.data.user.role, "ISSUER");
    issuerId = bodyIssuer.data.user.id;
    issuerToken = signToken({ sub: issuerId, username: "issuer_alice", role: "ISSUER" });

    // Create VERIFIER
    const resVerifier = await fetch(`${baseUrl}/api/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        username: "verifier_bob",
        email: "bob@employer.org",
        password: "VerifierBob123!",
        role: "VERIFIER",
      }),
    });
    assert.strictEqual(resVerifier.status, 201);
    const bodyVerifier = await resVerifier.json();
    assert.strictEqual(bodyVerifier.data.user.username, "verifier_bob");
    assert.strictEqual(bodyVerifier.data.user.role, "VERIFIER");
    verifierId = bodyVerifier.data.user.id;
    verifierToken = signToken({ sub: verifierId, username: "verifier_bob", role: "VERIFIER" });
  });

  it("Step 2: RBAC prevents non-admin from accessing User Management", async () => {
    const resIssuer = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${issuerToken}` },
    });
    assert.strictEqual(resIssuer.status, 403);

    const resVerifier = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${verifierToken}` },
    });
    assert.strictEqual(resVerifier.status, 403);
  });

  it("Step 3: ISSUER registers certificate on local blockchain and off-chain storage", async () => {
    const boundary = "----WebKitFormBoundaryE2ETest" + Date.now();
    const preamble = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificateId"',
      "",
      sampleCertId,
      `--${boundary}`,
      'Content-Disposition: form-data; name="recipientName"',
      "",
      "John Doe",
      `--${boundary}`,
      'Content-Disposition: form-data; name="courseName"',
      "",
      "Cryptography & Network Security",
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificate"; filename="cert-e2e.pdf"',
      "Content-Type: application/pdf",
      "",
      certContent.toString("binary"),
      `--${boundary}--`,
      "",
    ].join("\r\n");

    const res = await fetch(`${baseUrl}/api/certificates`, {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        Authorization: `Bearer ${issuerToken}`,
      },
      body: Buffer.from(preamble, "binary"),
    });

    assert.strictEqual(res.status, 201);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.data.certificateId, sampleCertId);
    assert.ok(json.data.txHash, "Should return transaction hash");
    assert.ok(json.data.sha256Hex, "Should return SHA-256 file hash");
  });

  it("Step 4: Certificate Detail page verifies active on-chain presence", async () => {
    const res = await fetch(`${baseUrl}/api/certificates/${sampleCertId}`, {
      headers: { Authorization: `Bearer ${issuerToken}` },
    });
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.data.certificateId, sampleCertId);
    assert.strictEqual(json.data.blockchain.exists, true);
    assert.strictEqual(json.data.blockchain.revoked, false);
    assert.strictEqual(json.data.chainStatus, "ACTIVE");
  });

  it("Step 5: VERIFIER verifies legitimate certificate → VALID", async () => {
    const boundary = "----WebKitFormBoundaryVerifyValid" + Date.now();
    const preamble = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificateId"',
      "",
      sampleCertId,
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificate"; filename="cert-original.pdf"',
      "Content-Type: application/pdf",
      "",
      certContent.toString("binary"),
      `--${boundary}--`,
      "",
    ].join("\r\n");

    const res = await fetch(`${baseUrl}/api/certificates/verify`, {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        Authorization: `Bearer ${verifierToken}`,
      },
      body: Buffer.from(preamble, "binary"),
    });

    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.data.status, "VALID");
    assert.strictEqual(json.data.hashMatches, true);
    assert.strictEqual(json.data.revoked, false);
  });

  it("Step 6: VERIFIER verifies tampered file → TAMPERED", async () => {
    const boundary = "----WebKitFormBoundaryVerifyTampered" + Date.now();
    const preamble = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificateId"',
      "",
      sampleCertId,
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificate"; filename="cert-tampered.pdf"',
      "Content-Type: application/pdf",
      "",
      tamperedContent.toString("binary"),
      `--${boundary}--`,
      "",
    ].join("\r\n");

    const res = await fetch(`${baseUrl}/api/certificates/verify`, {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        Authorization: `Bearer ${verifierToken}`,
      },
      body: Buffer.from(preamble, "binary"),
    });

    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.data.status, "TAMPERED");
    assert.strictEqual(json.data.hashMatches, false);
  });

  it("Step 7: VERIFIER verifies nonexistent certificate ID → NOT_FOUND", async () => {
    const boundary = "----WebKitFormBoundaryVerifyNotFound" + Date.now();
    const preamble = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificateId"',
      "",
      "CERT-TOTALLY-NONEXISTENT-999",
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificate"; filename="cert-dummy.pdf"',
      "Content-Type: application/pdf",
      "",
      certContent.toString("binary"),
      `--${boundary}--`,
      "",
    ].join("\r\n");

    const res = await fetch(`${baseUrl}/api/certificates/verify`, {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        Authorization: `Bearer ${verifierToken}`,
      },
      body: Buffer.from(preamble, "binary"),
    });

    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.data.status, "NOT_FOUND");
  });

  it("Step 8: ISSUER revokes own certificate on blockchain", async () => {
    const res = await fetch(`${baseUrl}/api/certificates/${sampleCertId}/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${issuerToken}` },
    });

    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.ok(json.data.txHash, "Revocation transaction hash must be returned");
  });

  it("Step 9: Post-Revocation verification returns REVOKED", async () => {
    const boundary = "----WebKitFormBoundaryVerifyRevoked" + Date.now();
    const preamble = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificateId"',
      "",
      sampleCertId,
      `--${boundary}`,
      'Content-Disposition: form-data; name="certificate"; filename="cert-revoked.pdf"',
      "Content-Type: application/pdf",
      "",
      certContent.toString("binary"),
      `--${boundary}--`,
      "",
    ].join("\r\n");

    const res = await fetch(`${baseUrl}/api/certificates/verify`, {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        Authorization: `Bearer ${verifierToken}`,
      },
      body: Buffer.from(preamble, "binary"),
    });

    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.data.status, "REVOKED");
    assert.strictEqual(json.data.revoked, true);
  });

  it("Step 10: Verification logs and system activity feed reflect real audit events", async () => {
    // Check VERIFIER's verification logs
    const resLogs = await fetch(`${baseUrl}/api/verification-logs`, {
      headers: { Authorization: `Bearer ${verifierToken}` },
    });
    assert.strictEqual(resLogs.status, 200);
    const bodyLogs = await resLogs.json();
    assert.ok(Array.isArray(bodyLogs.data.logs));
    assert.ok(bodyLogs.data.logs.length >= 3, "Should contain at least 3 verifications performed by Bob");

    // Check ADMIN's activity feed
    const resAct = await fetch(`${baseUrl}/api/activity`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(resAct.status, 200);
    const bodyAct = await resAct.json();
    assert.ok(Array.isArray(bodyAct.data.activity));

    const types = bodyAct.data.activity.map((a: { type: string }) => a.type);
    assert.ok(types.includes("REGISTRATION"), "Must include registration event");
    assert.ok(types.includes("REVOCATION"), "Must include revocation event");
    assert.ok(types.includes("VERIFICATION"), "Must include verification event");
  });

  it("Step 11: Real Dashboard Statistics match actual counts", async () => {
    const res = await fetch(`${baseUrl}/api/dashboard/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.ok(body.data.totalRegistered >= 1);
    assert.ok(body.data.revoked >= 1);
    assert.ok(body.data.totalIssuers >= 1);
    assert.ok(body.data.totalVerifiers >= 1);
  });

  it("Step 12: Chain Reset Consistency Check (Section 38)", async () => {
    // Insert a synthetic certificate record into SQLite representing a certificate
    // registered on a previous local chain deployment that is NOT present on current chain
    const db = getDb();
    const staleCertId = "CERT-STALE-OLD-CHAIN-999";
    db.prepare(`
      INSERT INTO certificates (
        certificate_id, sha256_hex, original_filename, stored_filename, file_size_bytes, mime_type,
        issuer_address, tx_hash, block_number, is_revoked, registered_at, created_at, updated_at
      ) VALUES (
        ?, ?, 'stale.pdf', 'stale.pdf', 1024, 'application/pdf',
        '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266', '0x1234', 1, 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'
      )
    `).run(staleCertId, "0x" + "11".repeat(32));

    // Fetch details of this stale certificate
    const res = await fetch(`${baseUrl}/api/certificates/${staleCertId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    // Must NOT report as Active!
    assert.strictEqual(body.data.blockchain.exists, false, "Must report exists: false on current chain");
    assert.strictEqual(body.data.chainStatus, "NOT_ON_CURRENT_CHAIN", "Must identify status as NOT_ON_CURRENT_CHAIN");
  });
});
