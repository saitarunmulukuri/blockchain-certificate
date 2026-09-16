/**
 * revoke.test.ts
 *
 * Phase 4 — Certificate Revocation HTTP API Tests
 *
 * Test groups:
 *  1. Authentication rejection (401) — unauthenticated revoke requests
 *  2. Role authorization (403) — VERIFIER cannot revoke
 *  3. Input validation — invalid certificate ID formats
 *  4. Not-found handling — nonexistent certificate
 *  5. Ownership enforcement — ISSUER cannot revoke another issuer's certificate
 *  6. Client cannot override issuer identity
 *  7. Authorization before mutation — no state change on auth failure
 *  8. Blockchain integration — ADMIN revokes; ISSUER revokes own cert;
 *     already-revoked returns 409; subsequent verify returns REVOKED
 *     (Tests 8+ only run when the Hardhat node is reachable)
 *
 * Strategy:
 *  - Auth/authz tests: in-memory SQLite, no Hardhat required.
 *  - Blockchain tests: require OWNER_PRIVATE_KEY + running Hardhat node.
 *    These are gracefully skipped when the environment is not available.
 *
 * Approach:
 *  - Boots createApp() on an ephemeral port (port 0) with in-memory SQLite.
 *  - Signs real HS256 JWTs.
 *  - Uses native Node.js fetch() for HTTP.
 *  - For blockchain tests: directly calls the service layer to register a
 *    certificate so we have a real on-chain entry to revoke.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import { initializeDatabase, closeDatabase, getDb } from "../src/database/db.js";
import { createUser } from "../src/services/auth/authService.js";
import { signToken } from "../src/services/auth/jwtService.js";
import { createApp } from "../src/app.js";
import type { AuthTokenPayload } from "../src/types/auth.js";

const TEST_SECRET = "test-jwt-secret-phase4-revoke-at-least-32-chars!!";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function httpRequest(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: string
): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body,
  });
  let parsed: unknown;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  return { status: res.status, body: parsed };
}

/** Check if the Hardhat node is reachable and OWNER_PRIVATE_KEY is set. */
async function isBlockchainAvailable(): Promise<boolean> {
  if (!process.env["OWNER_PRIVATE_KEY"]) return false;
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

// ---------------------------------------------------------------------------
// Main test suite
// ---------------------------------------------------------------------------

describe("Phase 4 — Certificate Revocation API", () => {
  let server: http.Server;
  let baseUrl: string;

  let adminToken: string;
  let issuerToken: string;
  let issuer2Token: string; // second ISSUER — for ownership tests
  let verifierToken: string;

  let adminUserId: number;
  let issuerUserId: number;
  let issuer2UserId: number;

  before(async () => {
    process.env["JWT_SECRET"] = TEST_SECRET;
    initializeDatabase(":memory:");

    const adminUser = await createUser({
      username: "revoke_admin",
      email: "admin@revoke.test",
      password: "AdminRevoke123!",
      role: "ADMIN",
    });
    adminUserId = adminUser.id;

    const issuerUser = await createUser({
      username: "revoke_issuer",
      email: "issuer@revoke.test",
      password: "IssuerRevoke123!",
      role: "ISSUER",
    });
    issuerUserId = issuerUser.id;

    const issuer2User = await createUser({
      username: "revoke_issuer2",
      email: "issuer2@revoke.test",
      password: "IssuerRevoke2123!",
      role: "ISSUER",
    });
    issuer2UserId = issuer2User.id;

    const verifierUser = await createUser({
      username: "revoke_verifier",
      email: "verifier@revoke.test",
      password: "VerifierRevoke123!",
      role: "VERIFIER",
    });

    adminToken = signToken({ sub: adminUserId, username: "revoke_admin", role: "ADMIN" });
    issuerToken = signToken({ sub: issuerUserId, username: "revoke_issuer", role: "ISSUER" });
    issuer2Token = signToken({ sub: issuer2UserId, username: "revoke_issuer2", role: "ISSUER" });
    verifierToken = signToken({ sub: verifierUser.id, username: "revoke_verifier", role: "VERIFIER" });

    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(() => {
    server?.close();
    closeDatabase();
  });

  // ===========================================================================
  // 1. AUTHENTICATION REJECTION
  // ===========================================================================

  describe("Authentication rejection (HTTP 401)", () => {
    it("No Authorization header → 401", async () => {
      const { status, body } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/CERT-REVOKE-TEST/revoke",
        { "Content-Type": "application/json" }
      );
      assert.strictEqual(status, 401, `Expected 401, got ${status}. Body: ${JSON.stringify(body)}`);
      const b = body as { success: boolean };
      assert.strictEqual(b.success, false);
    });

    it("Malformed Bearer token → 401", async () => {
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/CERT-REVOKE-TEST/revoke",
        { Authorization: "Bearer not.valid.token" }
      );
      assert.strictEqual(status, 401);
    });

    it("Basic scheme (not Bearer) → 401", async () => {
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/CERT-REVOKE-TEST/revoke",
        { Authorization: "Basic dXNlcjpwYXNz" }
      );
      assert.strictEqual(status, 401);
    });

    it("JWT signed with wrong secret → 401", async () => {
      const origSecret = process.env["JWT_SECRET"];
      process.env["JWT_SECRET"] = "wrong-secret-32-chars-minimum-length-1234";
      const wrongToken = signToken({ sub: adminUserId, username: "revoke_admin", role: "ADMIN" });
      process.env["JWT_SECRET"] = origSecret;

      const { status } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/CERT-REVOKE-TEST/revoke",
        { Authorization: `Bearer ${wrongToken}` }
      );
      assert.strictEqual(status, 401);
    });

    it("Expired JWT → 401", async () => {
      const expiredToken = signToken(
        { sub: adminUserId, username: "revoke_admin", role: "ADMIN" },
        { expiresIn: "0s" }
      );
      await new Promise((r) => setTimeout(r, 1100));
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/CERT-REVOKE-TEST/revoke",
        { Authorization: `Bearer ${expiredToken}` }
      );
      assert.strictEqual(status, 401);
    });
  });

  // ===========================================================================
  // 2. ROLE AUTHORIZATION
  // ===========================================================================

  describe("Role authorization (HTTP 403 for VERIFIER)", () => {
    it("VERIFIER cannot revoke any certificate → 403", async () => {
      const { status, body } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/CERT-REVOKE-TEST/revoke",
        { Authorization: `Bearer ${verifierToken}` }
      );
      assert.strictEqual(status, 403, `Expected 403, got ${status}. Body: ${JSON.stringify(body)}`);
      const b = body as { success: boolean; error: { status: number } };
      assert.strictEqual(b.success, false);
      assert.strictEqual(b.error.status, 403);
    });

    it("VERIFIER with valid token still gets 403 (not 401)", async () => {
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/ANY-CERT-ID/revoke",
        { Authorization: `Bearer ${verifierToken}` }
      );
      assert.strictEqual(status, 403);
    });
  });

  // ===========================================================================
  // 3. INPUT VALIDATION — no blockchain needed
  // ===========================================================================

  describe("Input validation — authenticated requests, no blockchain", () => {
    // ADMIN is authenticated and authorized — errors come from service validation
    it("Empty certificate ID in path → reaches service validation", async () => {
      // Express won't route '/api/certificates//revoke' — so test with a cert that
      // doesn't exist. The service will return 404 (not a 400 validation error for empty id)
      // since the path param `:id` can't be empty in Express routing.
      // Verify the route structure is correct instead.
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/NONEXISTENT-CERT-ID-REVOKETEST/revoke",
        {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        }
      );
      // 404 = exists but not found; anything but 401/403 means auth passed
      assert.ok(status !== 401 && status !== 403, `Auth should have passed, got ${status}`);
    });

    it("cert ID that does not exist in DB → 404", async () => {
      const { status, body } = await httpRequest(
        baseUrl,
        "POST",
        "/api/certificates/CERT-DEFINITELY-DOES-NOT-EXIST-XYZ/revoke",
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.strictEqual(status, 404, `Expected 404 for unknown cert. Body: ${JSON.stringify(body)}`);
    });
  });

  // ===========================================================================
  // 4. OWNERSHIP ENFORCEMENT — using local DB without blockchain
  // ===========================================================================

  describe("Ownership enforcement — ISSUER may only revoke own certificates", () => {
    const CERT_ID_OWNED_BY_ISSUER1 = `CERT-OWN-ISSUER1-${Date.now()}`;
    const CERT_ID_OWNED_BY_ISSUER2 = `CERT-OWN-ISSUER2-${Date.now()}`;
    const CERT_ID_NULL_ISSUER = `CERT-NULL-ISSUER-${Date.now()}`;

    before(() => {
      // Insert fake DB records without going to blockchain.
      // This lets us test ownership logic in isolation.
      const db = getDb();
      const now = new Date().toISOString();

      // Certificate belonging to issuerUserId
      db.prepare(`
        INSERT INTO certificates (
          certificate_id, original_filename, stored_filename, mime_type,
          file_size_bytes, sha256_hex, issuer_address, issuer_user_id,
          tx_hash, block_number, is_revoked, registered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        CERT_ID_OWNED_BY_ISSUER1, "cert1.pdf", "cert1_stored.pdf", "application/pdf",
        1024, "0x" + "a".repeat(64), "0x" + "0".repeat(40), issuerUserId,
        "0x" + "b".repeat(64), 100, 0, now, now, now
      );

      // Certificate belonging to issuer2UserId
      db.prepare(`
        INSERT INTO certificates (
          certificate_id, original_filename, stored_filename, mime_type,
          file_size_bytes, sha256_hex, issuer_address, issuer_user_id,
          tx_hash, block_number, is_revoked, registered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        CERT_ID_OWNED_BY_ISSUER2, "cert2.pdf", "cert2_stored.pdf", "application/pdf",
        1024, "0x" + "c".repeat(64), "0x" + "0".repeat(40), issuer2UserId,
        "0x" + "d".repeat(64), 101, 0, now, now, now
      );

      // Certificate with NULL issuer_user_id (legacy / no owner)
      db.prepare(`
        INSERT INTO certificates (
          certificate_id, original_filename, stored_filename, mime_type,
          file_size_bytes, sha256_hex, issuer_address, issuer_user_id,
          tx_hash, block_number, is_revoked, registered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        CERT_ID_NULL_ISSUER, "cert3.pdf", "cert3_stored.pdf", "application/pdf",
        1024, "0x" + "e".repeat(64), "0x" + "0".repeat(40), null,
        "0x" + "f".repeat(64), 102, 0, now, now, now
      );
    });

    it("ISSUER cannot revoke another issuer's certificate → 403", async () => {
      const { status, body } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_OWNED_BY_ISSUER2}/revoke`,
        { Authorization: `Bearer ${issuerToken}` }
      );
      assert.strictEqual(status, 403, `Expected 403 for ownership violation. Body: ${JSON.stringify(body)}`);
      const b = body as { success: boolean; error: { message: string } };
      assert.strictEqual(b.success, false);
      assert.ok(
        b.error.message.toLowerCase().includes("issued"),
        `Expected ownership message, got: ${b.error.message}`
      );
    });

    it("ISSUER cannot revoke a certificate with null issuer_user_id → 403", async () => {
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_NULL_ISSUER}/revoke`,
        { Authorization: `Bearer ${issuerToken}` }
      );
      assert.strictEqual(status, 403, `Expected 403 for null issuer. Got ${status}`);
    });

    it("ADMIN can attempt to revoke any certificate (may fail at blockchain, not auth)", async () => {
      // ADMIN should pass auth/ownership checks and reach the blockchain call
      // (which will fail since there's no real blockchain). The error should
      // be 500 (blockchain failure), not 401 or 403.
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_OWNED_BY_ISSUER1}/revoke`,
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.ok(
        status !== 401 && status !== 403,
        `ADMIN should pass auth/ownership, got ${status}`
      );
    });

    it("ADMIN can attempt to revoke another issuer's certificate (auth passes)", async () => {
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_OWNED_BY_ISSUER2}/revoke`,
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.ok(
        status !== 401 && status !== 403,
        `ADMIN should pass ownership check for any cert, got ${status}`
      );
    });

    it("ISSUER can attempt to revoke their own certificate (ownership passes, may fail at blockchain)", async () => {
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_OWNED_BY_ISSUER1}/revoke`,
        { Authorization: `Bearer ${issuerToken}` }
      );
      // Should not be 401 or 403 (auth/ownership pass)
      // May be 500 (no blockchain in test) — that's expected
      assert.ok(
        status !== 401 && status !== 403,
        `ISSUER should pass ownership check for own cert, got ${status}`
      );
    });
  });

  // ===========================================================================
  // 5. CLIENT CANNOT OVERRIDE IDENTITY
  // ===========================================================================

  describe("Client cannot override issuer identity via body or headers", () => {
    const CERT_ID_OTHER = `CERT-IDENTITY-OVERRIDE-${Date.now()}`;

    before(() => {
      const db = getDb();
      const now = new Date().toISOString();
      // Create a cert owned by issuer2
      db.prepare(`
        INSERT INTO certificates (
          certificate_id, original_filename, stored_filename, mime_type,
          file_size_bytes, sha256_hex, issuer_address, issuer_user_id,
          tx_hash, block_number, is_revoked, registered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        CERT_ID_OTHER, "other.pdf", "other_stored.pdf", "application/pdf",
        512, "0x" + "9".repeat(64), "0x" + "0".repeat(40), issuer2UserId,
        "0x" + "8".repeat(64), 200, 0, now, now, now
      );
    });

    it("ISSUER sending issuerUserId in JSON body cannot elevate ownership → 403", async () => {
      // Even if the client sends a fake issuerUserId in the body claiming
      // they own the certificate, the service reads req.user.sub exclusively.
      const { status, body } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_OTHER}/revoke`,
        {
          Authorization: `Bearer ${issuerToken}`, // issuer1, not owner
          "Content-Type": "application/json",
        },
        JSON.stringify({
          // Attacker tries to claim they are issuer2 via request body
          issuerUserId: issuer2UserId,
          requestedByUserId: issuer2UserId,
        })
      );
      // Service must use req.user.sub (issuer1) not the body value (issuer2)
      assert.strictEqual(status, 403, `Client body override must be rejected. Got ${status}, body: ${JSON.stringify(body)}`);
    });

    it("ISSUER sending requestedByRole:ADMIN in body cannot bypass ownership → 403", async () => {
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_OTHER}/revoke`,
        {
          Authorization: `Bearer ${issuerToken}`,
          "Content-Type": "application/json",
        },
        JSON.stringify({ requestedByRole: "ADMIN" }) // Attacker claims ADMIN role
      );
      // Service uses req.user.role (ISSUER), not the body claim
      assert.strictEqual(status, 403, `Role override via body must be rejected`);
    });
  });

  // ===========================================================================
  // 6. ALREADY REVOKED — local DB fast-path (no blockchain)
  // ===========================================================================

  describe("Already revoked certificate (local DB cache)", () => {
    const CERT_ID_ALREADY_REVOKED = `CERT-ALREADY-REVOKED-${Date.now()}`;

    before(() => {
      const db = getDb();
      const now = new Date().toISOString();
      // Insert a certificate that is already revoked locally
      db.prepare(`
        INSERT INTO certificates (
          certificate_id, original_filename, stored_filename, mime_type,
          file_size_bytes, sha256_hex, issuer_address, issuer_user_id,
          tx_hash, block_number, is_revoked, revoked_at, registered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        CERT_ID_ALREADY_REVOKED, "revoked.pdf", "revoked_stored.pdf", "application/pdf",
        512, "0x" + "7".repeat(64), "0x" + "0".repeat(40), adminUserId,
        "0x" + "6".repeat(64), 99, 1, now, now, now, now
      );
    });

    it("ADMIN attempting to revoke already-revoked cert → 409 Conflict", async () => {
      const { status, body } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_ALREADY_REVOKED}/revoke`,
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.strictEqual(status, 409, `Expected 409 for already-revoked cert. Body: ${JSON.stringify(body)}`);
      const b = body as { success: boolean; error: { status: number } };
      assert.strictEqual(b.success, false);
      assert.strictEqual(b.error.status, 409);
    });

    it("ISSUER attempting to revoke already-revoked own cert → 409 (ownership irrelevant once revoked)", async () => {
      // Insert a revoked cert owned by issuer1
      const REVOKED_CERT_ISSUER1 = `CERT-REVOKED-ISSUER1-${Date.now()}`;
      const db = getDb();
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO certificates (
          certificate_id, original_filename, stored_filename, mime_type,
          file_size_bytes, sha256_hex, issuer_address, issuer_user_id,
          tx_hash, block_number, is_revoked, revoked_at, registered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        REVOKED_CERT_ISSUER1, "rv2.pdf", "rv2_stored.pdf", "application/pdf",
        512, "0x" + "5".repeat(64), "0x" + "0".repeat(40), issuerUserId,
        "0x" + "4".repeat(64), 98, 1, now, now, now, now
      );

      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${REVOKED_CERT_ISSUER1}/revoke`,
        { Authorization: `Bearer ${issuerToken}` }
      );
      assert.strictEqual(status, 409, `Expected 409 for already-revoked own cert.`);
    });
  });

  // ===========================================================================
  // 7. AUTHORIZATION HAPPENS BEFORE MUTATION
  // ===========================================================================

  describe("Authorization happens before any mutation", () => {
    it("VERIFIER revoke attempt leaves DB unchanged", async () => {
      const db = getDb();
      const CERT_ID_GUARD = `CERT-GUARD-${Date.now()}`;
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO certificates (
          certificate_id, original_filename, stored_filename, mime_type,
          file_size_bytes, sha256_hex, issuer_address, issuer_user_id,
          tx_hash, block_number, is_revoked, registered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        CERT_ID_GUARD, "guard.pdf", "guard_stored.pdf", "application/pdf",
        512, "0x" + "3".repeat(64), "0x" + "0".repeat(40), issuerUserId,
        "0x" + "2".repeat(64), 97, 0, now, now, now
      );

      // Attempt revoke as VERIFIER
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_GUARD}/revoke`,
        { Authorization: `Bearer ${verifierToken}` }
      );
      assert.strictEqual(status, 403);

      // Verify DB was NOT modified
      const row = db
        .prepare("SELECT is_revoked FROM certificates WHERE certificate_id = ?")
        .get(CERT_ID_GUARD) as { is_revoked: number } | undefined;
      assert.ok(row, "Certificate row must still exist");
      assert.strictEqual(row.is_revoked, 0, "is_revoked must remain 0 after 403 rejection");
    });

    it("ISSUER revoke of another issuer's cert leaves DB unchanged → 403, no mutation", async () => {
      const db = getDb();
      const CERT_ID_GUARD2 = `CERT-GUARD2-${Date.now()}`;
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO certificates (
          certificate_id, original_filename, stored_filename, mime_type,
          file_size_bytes, sha256_hex, issuer_address, issuer_user_id,
          tx_hash, block_number, is_revoked, registered_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        CERT_ID_GUARD2, "guard2.pdf", "guard2_stored.pdf", "application/pdf",
        512, "0x" + "1".repeat(64), "0x" + "0".repeat(40), issuer2UserId,
        "0x" + "a1".repeat(32), 96, 0, now, now, now
      );

      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${CERT_ID_GUARD2}/revoke`,
        { Authorization: `Bearer ${issuerToken}` }
      );
      assert.strictEqual(status, 403);

      const row = db
        .prepare("SELECT is_revoked FROM certificates WHERE certificate_id = ?")
        .get(CERT_ID_GUARD2) as { is_revoked: number } | undefined;
      assert.ok(row);
      assert.strictEqual(row.is_revoked, 0, "is_revoked must remain 0 after ownership violation");
    });
  });

  // ===========================================================================
  // 8. BLOCKCHAIN INTEGRATION TESTS (Hardhat required)
  // ===========================================================================

  describe("Blockchain integration — revocation workflow", () => {
    // These tests are skipped if the blockchain is not available
    let blockchainAvailable = false;

    before(async () => {
      blockchainAvailable = await isBlockchainAvailable();
      if (!blockchainAvailable) {
        console.log(
          "  [revoke.test] Skipping blockchain tests — Hardhat node not available or OWNER_PRIVATE_KEY not set."
        );
      }
    });

    it("ADMIN can revoke an existing certificate → 200 with txHash", async () => {
      if (!blockchainAvailable) return;

      // Register a certificate via service layer first
      const { registerCertificate } = await import("../src/services/certificateService.js");
      const { initializeBlockchainService } = await import(
        "../src/services/blockchain/blockchainService.js"
      );

      // Ensure blockchain service is initialized
      try {
        initializeBlockchainService();
      } catch {
        // May already be initialized
      }

      const certId = `CERT-REVOKE-ADMIN-${Date.now()}`;
      await registerCertificate({
        certificateId: certId,
        fileBuffer: Buffer.from(`admin revoke test ${certId}`),
        originalFilename: "admin_revoke.pdf",
        mimeType: "application/pdf",
        issuerUserId: adminUserId,
      });

      // Revoke it via HTTP API as ADMIN
      const { status, body } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${certId}/revoke`,
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.strictEqual(status, 200, `Expected 200. Body: ${JSON.stringify(body)}`);

      const b = body as {
        success: boolean;
        message: string;
        data: { certificateId: string; txHash: string; blockNumber: number; revokedAt: string };
      };
      assert.strictEqual(b.success, true);
      assert.strictEqual(b.data.certificateId, certId);
      assert.ok(b.data.txHash.startsWith("0x"), "txHash must be 0x-prefixed");
      assert.ok(b.data.blockNumber > 0, "blockNumber must be positive");
      assert.ok(b.data.revokedAt, "revokedAt must be present");
    });

    it("ADMIN revoke: local DB is_revoked updated to 1 after revocation", async () => {
      if (!blockchainAvailable) return;

      const { registerCertificate } = await import("../src/services/certificateService.js");

      const certId = `CERT-REVOKE-DB-UPDATE-${Date.now()}`;
      await registerCertificate({
        certificateId: certId,
        fileBuffer: Buffer.from(`db update test ${certId}`),
        originalFilename: "db_update.pdf",
        mimeType: "application/pdf",
        issuerUserId: adminUserId,
      });

      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${certId}/revoke`,
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.strictEqual(status, 200);

      // Verify local DB was updated
      const db = getDb();
      const row = db
        .prepare("SELECT is_revoked, revoked_at FROM certificates WHERE certificate_id = ?")
        .get(certId) as { is_revoked: number; revoked_at: string | null } | undefined;
      assert.ok(row, "Certificate must exist in DB");
      assert.strictEqual(row.is_revoked, 1, "is_revoked must be 1 after revocation");
      assert.ok(row.revoked_at, "revoked_at must be set");
    });

    it("ISSUER can revoke their own certificate → 200", async () => {
      if (!blockchainAvailable) return;

      const { registerCertificate } = await import("../src/services/certificateService.js");

      const certId = `CERT-REVOKE-ISSUER-OWN-${Date.now()}`;
      await registerCertificate({
        certificateId: certId,
        fileBuffer: Buffer.from(`issuer own revoke ${certId}`),
        originalFilename: "issuer_revoke.pdf",
        mimeType: "application/pdf",
        issuerUserId: issuerUserId,
      });

      const { status, body } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${certId}/revoke`,
        { Authorization: `Bearer ${issuerToken}` }
      );
      assert.strictEqual(status, 200, `Expected 200 for ISSUER revoking own cert. Body: ${JSON.stringify(body)}`);
      const b = body as { success: boolean; data: { txHash: string } };
      assert.strictEqual(b.success, true);
      assert.ok(b.data.txHash.startsWith("0x"));
    });

    it("Revoking already-revoked certificate → 409 Conflict", async () => {
      if (!blockchainAvailable) return;

      const { registerCertificate } = await import("../src/services/certificateService.js");

      const certId = `CERT-DOUBLE-REVOKE-${Date.now()}`;
      await registerCertificate({
        certificateId: certId,
        fileBuffer: Buffer.from(`double revoke test ${certId}`),
        originalFilename: "double_revoke.pdf",
        mimeType: "application/pdf",
        issuerUserId: adminUserId,
      });

      // First revocation — should succeed
      const first = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${certId}/revoke`,
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.strictEqual(first.status, 200, "First revoke must succeed");

      // Second revocation — should fail with 409
      const second = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${certId}/revoke`,
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.strictEqual(second.status, 409, `Expected 409 on double revoke. Body: ${JSON.stringify(second.body)}`);
    });

    it("Subsequent verify of revoked certificate reports REVOKED status", async () => {
      if (!blockchainAvailable) return;

      const { registerCertificate } = await import("../src/services/certificateService.js");
      const fileContent = Buffer.from(`verify after revoke test content ${Date.now()}`);
      const certId = `CERT-VERIFY-AFTER-REVOKE-${Date.now()}`;

      await registerCertificate({
        certificateId: certId,
        fileBuffer: fileContent,
        originalFilename: "verify_after_revoke.pdf",
        mimeType: "application/pdf",
        issuerUserId: adminUserId,
      });

      // Revoke it
      const revokeRes = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${certId}/revoke`,
        { Authorization: `Bearer ${adminToken}` }
      );
      assert.strictEqual(revokeRes.status, 200, "Revocation must succeed before verify test");

      // Now verify it — must report REVOKED
      const boundary = "verify-after-revoke-boundary";
      const verifyBody = buildMultipartBody(boundary, certId, fileContent);

      const verifyRes = await fetch(
        `${baseUrl}/api/certificates/verify`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${adminToken}`,
            "Content-Type": `multipart/form-data; boundary=${boundary}`,
          },
          body: verifyBody,
        }
      );
      assert.strictEqual(verifyRes.status, 200);

      const verifyBody2 = await verifyRes.json() as {
        success: boolean;
        data: { status: string; revoked: boolean };
      };
      assert.strictEqual(verifyBody2.data.status, "REVOKED", "Verify must report REVOKED after revocation");
      assert.strictEqual(verifyBody2.data.revoked, true);
    });

    it("ISSUER cannot revoke a certificate registered by another issuer (blockchain integration)", async () => {
      if (!blockchainAvailable) return;

      const { registerCertificate } = await import("../src/services/certificateService.js");

      const certId = `CERT-ISSUER2-OWNERSHIP-BC-${Date.now()}`;
      // Register with issuer2
      await registerCertificate({
        certificateId: certId,
        fileBuffer: Buffer.from(`issuer2 cert ${certId}`),
        originalFilename: "issuer2_cert.pdf",
        mimeType: "application/pdf",
        issuerUserId: issuer2UserId,
      });

      // issuer1 tries to revoke issuer2's certificate
      const { status } = await httpRequest(
        baseUrl,
        "POST",
        `/api/certificates/${certId}/revoke`,
        { Authorization: `Bearer ${issuerToken}` }  // issuer1, not issuer2
      );
      assert.strictEqual(status, 403, `ISSUER must not be able to revoke another issuer's cert`);
    });
  });
});

// ---------------------------------------------------------------------------
// Multipart helper (borrowed from rbac.test.ts)
// ---------------------------------------------------------------------------

function buildMultipartBody(
  boundary: string,
  certificateId: string,
  fileContent: Buffer
): Buffer {
  const lines: string[] = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="certificateId"`,
    ``,
    certificateId,
    `--${boundary}`,
    `Content-Disposition: form-data; name="certificate"; filename="test.pdf"`,
    `Content-Type: application/pdf`,
    ``,
  ];
  const header = Buffer.from(lines.join("\r\n") + "\r\n");
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
  return Buffer.concat([header, fileContent, footer]);
}
