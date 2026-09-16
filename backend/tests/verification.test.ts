/**
 * verification.test.ts
 *
 * Tests for Stage D: Blockchain-Based Certificate Verification & Query APIs.
 *
 * Test Groups:
 *  Group 1 — Unit tests for validation and SHA-256 integrity
 *  Group 2 — Integration tests requiring Hardhat node
 *    - VALID state (registered certificate + matching file)
 *    - TAMPERED state (registered certificate + modified file)
 *    - NOT_FOUND state (unregistered certificate ID)
 *    - REVOKED state (revoked on-chain + original file)
 *    - Verification does NOT mine new block or submit tx (read-only proof)
 *    - Verification does NOT persist uploaded files to disk
 *    - Infrastructure / RPC error does NOT return NOT_FOUND
 *  Group 3 — Query / Inspection tests
 *    - getCertificateDetails for valid certificate
 *    - getCertificateDetails for unknown certificate (404)
 *    - listCertificates returns registered records
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ── imports from source ────────────────────────────────────────────────────

import {
  validateCertificateId,
  registerCertificate,
  verifyCertificateDocument,
  getCertificateDetails,
  listCertificates,
} from "../src/services/certificateService.js";
import { hashBuffer } from "../src/services/hashing/hashingService.js";
import { revokeOnChainForTesting } from "./helpers/testBlockchain.js";

// ============================================================================
// Group 1 — Unit tests: Validation & Hash Integrity
// ============================================================================

describe("Stage D — Verification Unit Tests", () => {
  it("rejects missing or empty certificateId", () => {
    assert.throws(() => validateCertificateId(""), { message: /required/ });
    assert.throws(() => validateCertificateId("   "), { message: /required/ });
    assert.throws(() => validateCertificateId(null), { message: /required/ });
  });

  it("rejects invalid certificateId (control characters, backslash)", () => {
    assert.throws(() => validateCertificateId("CERT\\001"), { message: /control characters or backslashes/ });
    assert.throws(() => validateCertificateId("CERT\n001"), { message: /control characters or backslashes/ });
  });

  it("produces deterministic 0x-prefixed 64-char SHA-256 for file buffer", () => {
    const buf = Buffer.from("Sample certificate content for Stage D unit test");
    const h1 = hashBuffer(buf);
    const h2 = hashBuffer(buf);

    assert.strictEqual(h1.hex, h2.hex);
    assert.ok(h1.hex.startsWith("0x"));
    assert.strictEqual(h1.hex.length, 66); // 0x + 64 hex chars (bytes32)
  });

  it("detects modification: different buffer produces different hash", () => {
    const original = Buffer.from("Original Degree Certificate — Alice");
    const tampered = Buffer.from("Tampered Degree Certificate — Alice");

    assert.notStrictEqual(hashBuffer(original).hex, hashBuffer(tampered).hex);
  });
});

// ============================================================================
// Group 2 — Integration tests (require running Hardhat node)
// ============================================================================

const HARDHAT_ACCOUNT_0_KEY =
  process.env["OWNER_PRIVATE_KEY"] ??
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

async function isHardhatRunning(
  rpcUrl = "http://127.0.0.1:8545",
  timeoutMs = 1000
): Promise<boolean> {
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "eth_blockNumber",
        params: [],
        id: 1,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { result?: string };
    return typeof data?.result === "string";
  } catch {
    return false;
  }
}

describe("Stage D — Verification Integration (requires Hardhat node)", async () => {
  const hardhatAvailable = await isHardhatRunning();

  if (!hardhatAvailable) {
    it("SKIPPED — Hardhat node is not running", () => {
      console.warn(
        "[test] Skipping integration tests: Hardhat node not reachable at http://127.0.0.1:8545"
      );
    });
    return;
  }

  let tempUploadDir: string;
  let tempDbPath: string;

  before(async () => {
    tempUploadDir = await mkdtemp(path.join(tmpdir(), "cert-verify-upload-"));
    process.env["UPLOAD_DIRECTORY"] = tempUploadDir;

    tempDbPath = path.join(
      await mkdtemp(path.join(tmpdir(), "cert-verify-db-")),
      "test.db"
    );

    process.env["OWNER_PRIVATE_KEY"] = HARDHAT_ACCOUNT_0_KEY;

    const { initializeDatabase } = await import("../src/database/db.js");
    initializeDatabase(tempDbPath);

    const { initializeBlockchainService } = await import(
      "../src/services/blockchain/blockchainService.js"
    );
    initializeBlockchainService();
  });

  after(async () => {
    const { closeDatabase } = await import("../src/database/db.js");
    closeDatabase();
    await rm(tempUploadDir, { recursive: true, force: true }).catch(() => {});
    await rm(path.dirname(tempDbPath), { recursive: true, force: true }).catch(() => {});
  });

  it("state NOT_FOUND: verifying an unregistered certificate returns NOT_FOUND", async () => {
    const unknownId = `CERT-UNKNOWN-${Date.now()}`;
    const dummyBuffer = Buffer.from("Unregistered certificate document content");

    const result = await verifyCertificateDocument({
      certificateId: unknownId,
      fileBuffer: dummyBuffer,
    });

    assert.strictEqual(result.status, "NOT_FOUND");
    assert.strictEqual(result.exists, false);
    assert.strictEqual(result.hashMatches, false);
    assert.strictEqual(result.revoked, false);
    assert.strictEqual(result.certificateId, unknownId);
    assert.strictEqual(result.issuerAddress, undefined);
    assert.strictEqual(result.registeredAt, undefined);
  });

  it("state VALID: verifying a registered certificate with matching file returns VALID", async () => {
    const certId = `CERT-VALID-${Date.now()}`;
    const originalContent = Buffer.from(`Valid Academic Degree Certificate - ID: ${certId}`);

    // Register on blockchain and in local SQLite
    const regResult = await registerCertificate({
      certificateId: certId,
      fileBuffer: originalContent,
      originalFilename: "degree.pdf",
      mimeType: "application/pdf",
    });

    assert.strictEqual(regResult.certificateId, certId);

    // Verify using identical content
    const verifyResult = await verifyCertificateDocument({
      certificateId: certId,
      fileBuffer: originalContent,
    });

    assert.strictEqual(verifyResult.status, "VALID");
    assert.strictEqual(verifyResult.exists, true);
    assert.strictEqual(verifyResult.hashMatches, true);
    assert.strictEqual(verifyResult.revoked, false);
    assert.strictEqual(verifyResult.certificateId, certId);
    assert.ok(verifyResult.issuerAddress, "Must include issuer address");
    assert.ok(verifyResult.registeredAt, "Must include ISO registeredAt timestamp");
  });

  it("state TAMPERED: verifying a registered certificate with modified file returns TAMPERED", async () => {
    const certId = `CERT-TAMPER-${Date.now()}`;
    const originalContent = Buffer.from(`Original Authentic Certificate - ID: ${certId}`);
    const tamperedContent = Buffer.from(`Forged Tampered Certificate - ID: ${certId}`);

    await registerCertificate({
      certificateId: certId,
      fileBuffer: originalContent,
      originalFilename: "authentic.pdf",
      mimeType: "application/pdf",
    });

    const verifyResult = await verifyCertificateDocument({
      certificateId: certId,
      fileBuffer: tamperedContent,
    });

    assert.strictEqual(verifyResult.status, "TAMPERED");
    assert.strictEqual(verifyResult.exists, true);
    assert.strictEqual(verifyResult.hashMatches, false);
    assert.strictEqual(verifyResult.revoked, false);
    assert.strictEqual(verifyResult.certificateId, certId);
  });

  it("state REVOKED: verifying a revoked certificate with original file returns REVOKED", async () => {
    const certId = `CERT-REVOKE-${Date.now()}`;
    const originalContent = Buffer.from(`Revocable Certificate - ID: ${certId}`);

    await registerCertificate({
      certificateId: certId,
      fileBuffer: originalContent,
      originalFilename: "revocable.pdf",
      mimeType: "application/pdf",
    });

    // Revoke directly on-chain using owner contract
    const txHash = await revokeOnChainForTesting(certId);
    assert.ok(txHash.startsWith("0x"), "Revocation transaction confirmed");

    // Verify with original file
    const verifyResult = await verifyCertificateDocument({
      certificateId: certId,
      fileBuffer: originalContent,
    });

    assert.strictEqual(verifyResult.status, "REVOKED");
    assert.strictEqual(verifyResult.exists, true);
    assert.strictEqual(verifyResult.hashMatches, true);
    assert.strictEqual(verifyResult.revoked, true);
    assert.strictEqual(verifyResult.certificateId, certId);
  });

  it("read-only proof: verification does not advance block number or submit transactions", async () => {
    const { getProvider } = await import(
      "../src/services/blockchain/blockchainService.js"
    );
    const provider = getProvider();

    const blockBefore = await provider.getBlockNumber();

    const certId = `CERT-READONLY-${Date.now()}`;
    const fileBuffer = Buffer.from("Read-only test buffer");

    await verifyCertificateDocument({
      certificateId: certId,
      fileBuffer,
    });

    const blockAfter = await provider.getBlockNumber();

    assert.strictEqual(
      blockAfter,
      blockBefore,
      "Block number must not change during verification"
    );
  });

  it("ephemeral proof: verification does not permanently store the uploaded file", async () => {
    const filesBefore = await readdir(tempUploadDir);

    const certId = `CERT-EPHEMERAL-${Date.now()}`;
    const fileBuffer = Buffer.from("Ephemeral verification file - should not be saved");

    await verifyCertificateDocument({
      certificateId: certId,
      fileBuffer,
    });

    const filesAfter = await readdir(tempUploadDir);

    assert.strictEqual(
      filesAfter.length,
      filesBefore.length,
      "Upload directory file count must remain unchanged after verification"
    );
  });

  it("infrastructure error: blockchain failure does not return NOT_FOUND", async () => {
    const { getContract } = await import(
      "../src/services/blockchain/blockchainService.js"
    );
    const originalContract = getContract();

    // Temporarily replace verifyCertificate with a rejected promise to simulate node down
    const contract = originalContract as unknown as Record<string, unknown>;
    const originalVerify = contract["verifyCertificate"];
    contract["verifyCertificate"] = async () => {
      throw new Error("RPC timeout: connection refused 127.0.0.1:8545");
    };

    try {
      await assert.rejects(
        async () => {
          await verifyCertificateDocument({
            certificateId: "ANY-ID",
            fileBuffer: Buffer.from("test"),
          });
        },
        (err: Error) => {
          assert.match(err.message, /verifyCertificate failed|RPC timeout/);
          return true;
        }
      );
    } finally {
      contract["verifyCertificate"] = originalVerify;
    }
  });

  // ==========================================================================
  // Group 3 — Query / Inspection Tests
  // ==========================================================================

  it("getCertificateDetails: returns combined local metadata and blockchain status", async () => {
    const certId = `CERT-QUERY-${Date.now()}`;
    const content = Buffer.from(`Queryable Certificate - ID: ${certId}`);

    await registerCertificate({
      certificateId: certId,
      fileBuffer: content,
      originalFilename: "diploma.pdf",
      mimeType: "application/pdf",
    });

    const details = await getCertificateDetails(certId);

    assert.strictEqual(details.certificateId, certId);
    assert.strictEqual(details.blockchain.exists, true);
    assert.strictEqual(details.blockchain.revoked, false);
    assert.ok(details.blockchain.issuerAddress);
    assert.ok(details.blockchain.registeredAt);

    assert.ok(details.local, "Local record must be present");
    assert.strictEqual(details.local.originalFilename, "diploma.pdf");
    assert.strictEqual(details.local.mimeType, "application/pdf");
    assert.strictEqual(details.local.fileSizeBytes, content.length);
    assert.ok(details.local.txHash.startsWith("0x"));
  });

  it("getCertificateDetails: throws 404 for unknown certificate", async () => {
    await assert.rejects(
      async () => {
        await getCertificateDetails("CERT-NONEXISTENT-999");
      },
      (err: { status?: number; message: string }) => {
        assert.strictEqual(err.status, 404);
        assert.match(err.message, /not found/);
        return true;
      }
    );
  });

  it("listCertificates: returns registered certificates from local database", async () => {
    const result = listCertificates(10, 0);

    assert.ok(Array.isArray(result.certificates));
    assert.ok(result.total >= 0);
    if (result.certificates.length > 0) {
      const first = result.certificates[0];
      assert.ok(first.certificateId);
      assert.ok(first.sha256Hex);
      assert.ok(first.txHash);
    }
  });
});
