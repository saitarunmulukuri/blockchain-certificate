/**
 * databaseCertificates.test.ts
 *
 * Approach 2 — Conventional Database Certificate Verification Tests
 *
 * Validates the complete conventional database implementation:
 *  1. Database certificate registration (201 Created)
 *  2. Duplicate certificate ID rejection (409 Conflict)
 *  3. Database VALID verification (hash matches, not revoked)
 *  4. Database TAMPERED verification (file content altered)
 *  5. Database revocation by ISSUER and ADMIN
 *  6. Database REVOKED verification
 *  7. Database NOT_FOUND verification (clear non-forgery wording)
 *  8. Role-based authorization on registration (VERIFIER -> 403, unauthenticated -> 401)
 *  9. Role-based authorization on revocation (VERIFIER -> 403)
 * 10. Issuer ownership enforcement on database revocation (cannot revoke another's cert -> 403)
 * 11. Invalid upload rejection (missing file -> 400)
 * 12. SHA-256 determinism & consistency
 * 13. Verification audit log records verification_method = 'DATABASE'
 * 14. Cross-approach isolation between Blockchain and Database records
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { initializeDatabase, closeDatabase, getDb } from "../src/database/db.js";
import { createUser, seedInitialAdmin } from "../src/services/auth/authService.js";
import { signToken } from "../src/services/auth/jwtService.js";
import { createApp } from "../src/app.js";
import { hashBuffer } from "../src/services/hashing/hashingService.js";
import type { AuthTokenPayload } from "../src/types/auth.js";

const TEST_SECRET = "test-jwt-secret-key-at-least-32-chars-long-for-db-cert-testing!!";

// ── Multipart Builder Helper ───────────────────────────────────────────────

function buildMultipartBody(
  boundary: string,
  fields: Record<string, string>,
  filename: string,
  fileContent: Buffer,
  fileField = "certificate",
  contentType = "application/pdf"
): Buffer {
  const parts: Buffer[] = [];

  for (const [key, value] of Object.entries(fields)) {
    const fieldHeader = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`
    );
    parts.push(fieldHeader);
  }

  const fileHeader = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${fileField}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`
  );
  parts.push(fileHeader);
  parts.push(fileContent);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

  return Buffer.concat(parts);
}

// ── HTTP Request Helper ───────────────────────────────────────────────────

async function httpRequest(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: string | Buffer
): Promise<{ status: number; body: Record<string, any> }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body,
  });

  let parsed: any;
  const text = await res.text();
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text };
  }

  return { status: res.status, body: parsed };
}

describe("Approach 2 — Conventional Database Certificate Verification", () => {
  let server: http.Server;
  let baseUrl: string;

  let adminToken: string;
  let issuer1Token: string;
  let issuer2Token: string;
  let verifierToken: string;

  let issuer1Id: number;
  let issuer2Id: number;

  const validDocBytes = Buffer.from("%PDF-1.4 Official Certificate Document Content 2026");
  const tamperedDocBytes = Buffer.from("%PDF-1.4 Altered Tampered Certificate Content 2026");

  before(async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    initializeDatabase(":memory:");

    const adminUser = await createUser({
      username: "db_admin",
      email: "admin@test.local",
      password: "Password123!",
      role: "ADMIN",
    });
    const issuer1 = await createUser({
      username: "db_issuer_1",
      email: "issuer1@test.local",
      password: "Password123!",
      role: "ISSUER",
    });
    const issuer2 = await createUser({
      username: "db_issuer_2",
      email: "issuer2@test.local",
      password: "Password123!",
      role: "ISSUER",
    });
    const verifier = await createUser({
      username: "db_verifier_1",
      email: "verifier1@test.local",
      password: "Password123!",
      role: "VERIFIER",
    });

    issuer1Id = issuer1.id;
    issuer2Id = issuer2.id;

    adminToken = signToken({
      sub: adminUser.id,
      username: adminUser.username,
      role: "ADMIN",
    });
    issuer1Token = signToken({
      sub: issuer1.id,
      username: issuer1.username,
      role: "ISSUER",
    });
    issuer2Token = signToken({
      sub: issuer2.id,
      username: issuer2.username,
      role: "ISSUER",
    });
    verifierToken = signToken({
      sub: verifier.id,
      username: verifier.username,
      role: "VERIFIER",
    });

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    closeDatabase();
  });

  // ── 1. Database Registration ─────────────────────────────────────────────

  it("1. ISSUER registers a certificate under Conventional Database approach", async () => {
    const boundary = "---------------------------dbtestboundary1";
    const certId = "CERT-DB-TEST-001";
    const payload = buildMultipartBody(
      boundary,
      {
        certificateId: certId,
        recipientName: "Alice Walker",
        verificationMethod: "DATABASE",
      },
      "degree_alice.pdf",
      validDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates",
      {
        Authorization: `Bearer ${issuer1Token}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.certificateId, certId);
    assert.strictEqual(res.body.data.recipientName, "Alice Walker");
    assert.strictEqual(res.body.data.verificationMethod, "DATABASE");
    assert.strictEqual(res.body.data.trustedRecord, "SQLite Database");
    assert.strictEqual(res.body.data.issuerUserId, issuer1Id);
    assert.strictEqual(res.body.data.txHash, "");
    assert.strictEqual(res.body.data.blockNumber, 0);

    const { hex: expectedHash } = hashBuffer(validDocBytes);
    assert.strictEqual(res.body.data.sha256Hex, expectedHash);
  });

  it("2. Registers via dedicated POST /api/certificates/database endpoint", async () => {
    const boundary = "---------------------------dbtestboundary2";
    const certId = "CERT-DB-TEST-002";
    const payload = buildMultipartBody(
      boundary,
      {
        certificateId: certId,
        recipientName: "Bob Smith",
      },
      "degree_bob.pdf",
      validDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database",
      {
        Authorization: `Bearer ${issuer1Token}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.certificateId, certId);
    assert.strictEqual(res.body.data.verificationMethod, "DATABASE");
  });

  it("3. Rejects duplicate certificate ID in database approach (409 Conflict)", async () => {
    const boundary = "---------------------------dbtestboundary3";
    const payload = buildMultipartBody(
      boundary,
      {
        certificateId: "CERT-DB-TEST-001",
        verificationMethod: "DATABASE",
      },
      "degree_dup.pdf",
      validDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates",
      {
        Authorization: `Bearer ${issuer1Token}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.error.message, /already registered/i);
  });

  // ── 2. Database Verification: VALID, TAMPERED, NOT_FOUND ──────────────────

  it("4. Database verification: VALID when uploaded document matches", async () => {
    const boundary = "---------------------------dbtestboundary4";
    const payload = buildMultipartBody(
      boundary,
      {
        certificateId: "CERT-DB-TEST-001",
        verificationMethod: "DATABASE",
      },
      "check_valid.pdf",
      validDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/verify",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.status, "VALID");
    assert.strictEqual(res.body.data.hashMatches, true);
    assert.strictEqual(res.body.data.exists, true);
    assert.strictEqual(res.body.data.revoked, false);
    assert.strictEqual(res.body.data.verificationMethod, "DATABASE");
    assert.strictEqual(res.body.data.trustedRecord, "SQLite Database");
    assert.strictEqual(res.body.data.recipientName, "Alice Walker");
  });

  it("5. Database verification: TAMPERED when document bytes differ", async () => {
    const boundary = "---------------------------dbtestboundary5";
    const payload = buildMultipartBody(
      boundary,
      {
        certificateId: "CERT-DB-TEST-001",
      },
      "check_tampered.pdf",
      tamperedDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/verify",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.status, "TAMPERED");
    assert.strictEqual(res.body.data.hashMatches, false);
    assert.strictEqual(res.body.data.exists, true);
    assert.strictEqual(res.body.data.revoked, false);
    assert.strictEqual(res.body.data.verificationMethod, "DATABASE");
    assert.notStrictEqual(res.body.data.submittedHash, res.body.data.storedHash);
  });

  it("6. Database verification: NOT_FOUND when certificate does not exist", async () => {
    const boundary = "---------------------------dbtestboundary6";
    const payload = buildMultipartBody(
      boundary,
      {
        certificateId: "CERT-NONEXISTENT-XYZ",
      },
      "check_notfound.pdf",
      validDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/verify",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.status, "NOT_FOUND");
    assert.strictEqual(res.body.data.exists, false);
    assert.match(res.body.data.message, /conventional database/i);
  });

  // ── 3. Database Revocation & REVOKED Verification ─────────────────────────

  it("7. ISSUER revokes own database certificate", async () => {
    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/CERT-DB-TEST-001/revoke",
      {
        Authorization: `Bearer ${issuer1Token}`,
      }
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.certificateId, "CERT-DB-TEST-001");
    assert.strictEqual(res.body.data.verificationMethod, "DATABASE");
    assert.ok(res.body.data.revokedAt);
  });

  it("8. Database verification: REVOKED after revocation", async () => {
    const boundary = "---------------------------dbtestboundary8";
    const payload = buildMultipartBody(
      boundary,
      {
        certificateId: "CERT-DB-TEST-001",
      },
      "check_revoked.pdf",
      validDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/verify",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.status, "REVOKED");
    assert.strictEqual(res.body.data.revoked, true);
  });

  it("9. Rejects revoking already-revoked database certificate (409 Conflict)", async () => {
    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/CERT-DB-TEST-001/revoke",
      {
        Authorization: `Bearer ${issuer1Token}`,
      }
    );

    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.error.message, /already revoked/i);
  });

  // ── 4. RBAC & Ownership Enforcement ──────────────────────────────────────

  it("10. VERIFIER cannot register a database certificate (403 Forbidden)", async () => {
    const boundary = "---------------------------dbtestboundary10";
    const payload = buildMultipartBody(
      boundary,
      { certificateId: "CERT-VERIFIER-FAIL" },
      "unauthorized.pdf",
      validDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 403);
  });

  it("11. Unauthenticated request to register is rejected (401 Unauthorized)", async () => {
    const boundary = "---------------------------dbtestboundary11";
    const payload = buildMultipartBody(
      boundary,
      { certificateId: "CERT-ANON-FAIL" },
      "anon.pdf",
      validDocBytes
    );

    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database",
      {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
      },
      payload
    );

    assert.strictEqual(res.status, 401);
  });

  it("12. ISSUER cannot revoke another issuer's database certificate (403 Forbidden)", async () => {
    // CERT-DB-TEST-002 was registered by issuer 1; issuer 2 attempts to revoke
    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/CERT-DB-TEST-002/revoke",
      {
        Authorization: `Bearer ${issuer2Token}`,
      }
    );

    assert.strictEqual(res.status, 403);
    assert.match(res.body.error.message, /Access denied/i);
  });

  it("13. ADMIN can revoke another issuer's database certificate (200 OK)", async () => {
    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/CERT-DB-TEST-002/revoke",
      {
        Authorization: `Bearer ${adminToken}`,
      }
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.certificateId, "CERT-DB-TEST-002");
    assert.strictEqual(res.body.data.verificationMethod, "DATABASE");
  });

  it("14. Missing certificate file in registration returns 400 Bad Request", async () => {
    const res = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database",
      {
        Authorization: `Bearer ${issuer1Token}`,
        "Content-Type": "application/json",
      },
      JSON.stringify({ certificateId: "CERT-NO-FILE" })
    );

    assert.strictEqual(res.status, 400);
  });

  // ── 5. Audit Log & Details ───────────────────────────────────────────────

  it("15. Verification logs record verificationMethod = 'DATABASE'", async () => {
    const res = await httpRequest(
      baseUrl,
      "GET",
      "/api/verification-logs?certificateId=CERT-DB-TEST-001",
      {
        Authorization: `Bearer ${adminToken}`,
      }
    );

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.data.logs.length >= 1);
    const log = res.body.data.logs[0];
    assert.strictEqual(log.verificationMethod, "DATABASE");
  });

  it("16. Certificate details route returns Conventional Database info with zero txHash", async () => {
    const res = await httpRequest(
      baseUrl,
      "GET",
      "/api/certificates/CERT-DB-TEST-001",
      {
        Authorization: `Bearer ${adminToken}`,
      }
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.certificateId, "CERT-DB-TEST-001");
    assert.strictEqual(res.body.data.verificationMethod, "DATABASE");
    assert.strictEqual(res.body.data.trustedRecord, "SQLite Database");
    assert.strictEqual(res.body.data.blockchain.exists, false);
    assert.strictEqual(res.body.data.local.txHash, "");
    assert.strictEqual(res.body.data.local.blockNumber, 0);
    assert.strictEqual(res.body.data.local.isRevoked, true);
  });

  it("17. Certificates list endpoint returns verificationMethod and supports ?method=DATABASE filter", async () => {
    const res = await httpRequest(
      baseUrl,
      "GET",
      "/api/certificates?method=DATABASE",
      {
        Authorization: `Bearer ${adminToken}`,
      }
    );

    assert.strictEqual(res.status, 200);
    assert.ok(res.body.data.certificates.length >= 2);
    for (const cert of res.body.data.certificates) {
      assert.strictEqual(cert.verificationMethod, "DATABASE");
    }
  });

  // ── 6. Full End-to-End Lifecycle on CERT-DB-E2E-001 ─────────────────────────

  it("18. Complete E2E lifecycle test on CERT-DB-E2E-001 (Register -> VALID -> TAMPERED -> Revoke -> REVOKED -> NOT_FOUND)", async () => {
    const certId = "CERT-DB-E2E-001";
    const originalDoc = Buffer.from("%PDF-1.4 Authoritative End-to-End Degree Certificate 2026");
    const tamperedDoc = Buffer.from("%PDF-1.4 Forged Modified Certificate Content");

    // 1. Register CERT-DB-E2E-001
    const regBoundary = "---------------------------e2ereg";
    const regPayload = buildMultipartBody(
      regBoundary,
      {
        certificateId: certId,
        recipientName: "E2E Candidate",
        verificationMethod: "DATABASE",
      },
      "candidate_degree.pdf",
      originalDoc
    );

    const regRes = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database",
      {
        Authorization: `Bearer ${issuer1Token}`,
        "Content-Type": `multipart/form-data; boundary=${regBoundary}`,
      },
      regPayload
    );

    assert.strictEqual(regRes.status, 201);
    assert.strictEqual(regRes.body.success, true);
    assert.strictEqual(regRes.body.data.certificateId, certId);
    assert.strictEqual(regRes.body.data.verificationMethod, "DATABASE");
    const { hex: originalHash } = hashBuffer(originalDoc);
    assert.strictEqual(regRes.body.data.sha256Hex, originalHash);

    // Confirm database record exists directly in SQLite
    const db = getDb();
    const storedRow = db
      .prepare("SELECT * FROM certificates WHERE certificate_id = ?")
      .get(certId) as Record<string, unknown> | undefined;
    assert.ok(storedRow);
    assert.strictEqual(storedRow.verification_method, "DATABASE");
    assert.strictEqual(storedRow.sha256_hex, originalHash);
    assert.strictEqual(Number(storedRow.is_revoked), 0);

    // 2. Verify original certificate -> VALID
    const verifyValidBoundary = "---------------------------e2evalid";
    const validVerifyPayload = buildMultipartBody(
      verifyValidBoundary,
      { certificateId: certId },
      "candidate_degree.pdf",
      originalDoc
    );

    const validVerifyRes = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/verify",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${verifyValidBoundary}`,
      },
      validVerifyPayload
    );

    assert.strictEqual(validVerifyRes.status, 200);
    assert.strictEqual(validVerifyRes.body.data.status, "VALID");
    assert.strictEqual(validVerifyRes.body.data.hashMatches, true);
    assert.strictEqual(validVerifyRes.body.data.revoked, false);
    assert.strictEqual(validVerifyRes.body.data.exists, true);
    assert.strictEqual(validVerifyRes.body.data.verificationMethod, "DATABASE");
    assert.strictEqual(validVerifyRes.body.data.trustedRecord, "SQLite Database");
    assert.strictEqual(validVerifyRes.body.data.verificationSource, "Centralized Database");

    // 3. Verify modified certificate -> TAMPERED
    const verifyTamperedBoundary = "---------------------------e2etampered";
    const tamperedVerifyPayload = buildMultipartBody(
      verifyTamperedBoundary,
      { certificateId: certId },
      "tampered_degree.pdf",
      tamperedDoc
    );

    const tamperedVerifyRes = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/verify",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${verifyTamperedBoundary}`,
      },
      tamperedVerifyPayload
    );

    assert.strictEqual(tamperedVerifyRes.status, 200);
    assert.strictEqual(tamperedVerifyRes.body.data.status, "TAMPERED");
    assert.strictEqual(tamperedVerifyRes.body.data.hashMatches, false);
    assert.strictEqual(tamperedVerifyRes.body.data.exists, true);
    assert.strictEqual(tamperedVerifyRes.body.data.verificationMethod, "DATABASE");

    // 4. Revoke certificate -> success
    const revokeRes = await httpRequest(
      baseUrl,
      "POST",
      `/api/certificates/database/${certId}/revoke`,
      {
        Authorization: `Bearer ${issuer1Token}`,
      }
    );

    assert.strictEqual(revokeRes.status, 200);
    assert.strictEqual(revokeRes.body.success, true);
    assert.strictEqual(revokeRes.body.data.certificateId, certId);
    assert.strictEqual(revokeRes.body.data.verificationMethod, "DATABASE");

    // 5. Verify again -> REVOKED
    const revokedVerifyRes = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/verify",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${verifyValidBoundary}`,
      },
      validVerifyPayload
    );

    assert.strictEqual(revokedVerifyRes.status, 200);
    assert.strictEqual(revokedVerifyRes.body.data.status, "REVOKED");
    assert.strictEqual(revokedVerifyRes.body.data.revoked, true);
    assert.strictEqual(revokedVerifyRes.body.data.verificationMethod, "DATABASE");

    // 6. Verify unknown ID -> NOT_FOUND
    const unknownBoundary = "---------------------------e2eunknown";
    const unknownVerifyPayload = buildMultipartBody(
      unknownBoundary,
      { certificateId: "CERT-DB-UNKNOWN-999" },
      "candidate_degree.pdf",
      originalDoc
    );

    const unknownVerifyRes = await httpRequest(
      baseUrl,
      "POST",
      "/api/certificates/database/verify",
      {
        Authorization: `Bearer ${verifierToken}`,
        "Content-Type": `multipart/form-data; boundary=${unknownBoundary}`,
      },
      unknownVerifyPayload
    );

    assert.strictEqual(unknownVerifyRes.status, 200);
    assert.strictEqual(unknownVerifyRes.body.data.status, "NOT_FOUND");
    assert.strictEqual(unknownVerifyRes.body.data.exists, false);
    assert.strictEqual(unknownVerifyRes.body.data.verificationMethod, "DATABASE");
    assert.match(
      unknownVerifyRes.body.data.message,
      /conventional database/i
    );
  });
});
