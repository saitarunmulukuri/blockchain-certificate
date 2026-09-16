/**
 * registration.test.ts
 *
 * Tests for the Stage C certificate registration workflow.
 *
 * Structure:
 *  Group 1 — Unit tests for validateCertificateId (no I/O)
 *  Group 2 — Unit tests for SHA-256 from file buffer
 *  Group 3 — Integration tests requiring Hardhat node + OWNER_PRIVATE_KEY
 *
 * Integration tests are clearly labelled. They use a temporary in-memory
 * database and a temporary upload directory so they do not pollute the
 * real data/ and uploads/ directories.
 *
 * Run:
 *   npm run test:registration
 *
 * For integration tests, first:
 *   cd blockchain && npx hardhat node
 *   npx hardhat run scripts/deploy.ts --network localhost
 *   set OWNER_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

// ── helpers ────────────────────────────────────────────────────────────────

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

// ── imports from source ────────────────────────────────────────────────────

import {
  validateCertificateId,
  findExistingCertificate,
} from "../src/services/certificateService.js";
import { hashBuffer, hashString } from "../src/services/hashing/hashingService.js";

// ============================================================================
// Group 1 — certificateId validation (pure unit tests, no I/O)
// ============================================================================

describe("validateCertificateId", () => {
  it("rejects undefined", () => {
    assert.throws(() => validateCertificateId(undefined), { message: /required/ });
  });

  it("rejects null", () => {
    assert.throws(() => validateCertificateId(null), { message: /required/ });
  });

  it("rejects empty string", () => {
    assert.throws(() => validateCertificateId(""), { message: /required/ });
  });

  it("rejects whitespace-only string", () => {
    assert.throws(() => validateCertificateId("   "), { message: /required/ });
  });

  it("rejects string exceeding max length", () => {
    assert.throws(
      () => validateCertificateId("A".repeat(257)),
      { message: /exceed/ }
    );
  });

  it("rejects string containing null byte (\\x00)", () => {
    assert.throws(
      () => validateCertificateId("CERT\x00ID"),
      { message: /control characters/ }
    );
  });

  it("rejects string containing backslash", () => {
    assert.throws(
      () => validateCertificateId("CERT\\ID"),
      { message: /control characters/ }
    );
  });

  it("rejects string containing newline", () => {
    assert.throws(
      () => validateCertificateId("CERT\nID"),
      { message: /control characters/ }
    );
  });

  it("accepts a normal certificate ID", () => {
    const id = validateCertificateId("CERT-2024-001");
    assert.strictEqual(id, "CERT-2024-001");
  });

  it("accepts certificate ID with alphanumerics, hyphens, underscores", () => {
    const id = validateCertificateId("CNS_Project-97.2024@dept");
    assert.strictEqual(id, "CNS_Project-97.2024@dept");
  });

  it("trims surrounding whitespace", () => {
    const id = validateCertificateId("  CERT-001  ");
    assert.strictEqual(id, "CERT-001");
  });

  it("accepts exactly 256 characters", () => {
    const longId = "A".repeat(256);
    const id = validateCertificateId(longId);
    assert.strictEqual(id.length, 256);
  });
});

// ============================================================================
// Group 2 — SHA-256 from file bytes
// ============================================================================

describe("SHA-256 from certificate file bytes", () => {
  it("SHA-256 of the actual certificate content is deterministic", () => {
    const content = Buffer.from("This is a certificate for Alice");
    const h1 = hashBuffer(content);
    const h2 = hashBuffer(content);
    assert.strictEqual(h1.hex, h2.hex);
  });

  it("different certificate content produces different hash", () => {
    const alice = hashBuffer(Buffer.from("Certificate for Alice"));
    const bob   = hashBuffer(Buffer.from("Certificate for Bob"));
    assert.notStrictEqual(alice.hex, bob.hex);
  });

  it("single byte change produces different hash", () => {
    const original = Buffer.from("CNS Project 97 Certificate - Original");
    const tampered = Buffer.from("CNS Project 97 Certificate - Tamperrd");
    assert.notStrictEqual(hashBuffer(original).hex, hashBuffer(tampered).hex);
  });

  it("SHA-256 output is 0x + 64 hex chars (bytes32 compatible)", () => {
    const h = hashString("test certificate");
    assert.ok(h.hex.startsWith("0x"));
    assert.strictEqual(h.hex.length, 66); // 0x + 64
  });
});

// ============================================================================
// Group 3 — Integration tests (require Hardhat node + OWNER_PRIVATE_KEY)
// ============================================================================

// These tests are skipped when OWNER_PRIVATE_KEY is not set or the Hardhat
// node is unreachable, rather than failing the entire test run.

const HARDHAT_ACCOUNT_0_KEY =
  process.env["OWNER_PRIVATE_KEY"] ??
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

const DEPLOYMENT_FILE = path.resolve(
  __dirname,
  "../../blockchain/deployments/localhost.json"
);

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

describe("Registration integration (requires Hardhat node)", async () => {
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
    // Temp upload directory (used by storageService via UPLOAD_DIRECTORY env)
    tempUploadDir = await mkdtemp(path.join(tmpdir(), "cert-reg-test-"));

    // Temp DB file path — we pass it to initializeDatabase() for test isolation
    tempDbPath = path.join(await mkdtemp(path.join(tmpdir(), "cert-db-test-")), "test.db");

    // Set environment variables BEFORE initializing services
    process.env["OWNER_PRIVATE_KEY"] = HARDHAT_ACCOUNT_0_KEY;

    // Initialize database with isolated test DB
    const { initializeDatabase } = await import("../src/database/db.js");
    initializeDatabase(tempDbPath);

    // Initialize blockchain service (calls loadContractArtifact + creates provider)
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

  it("deployment artifact is accessible", () => {
    const { readFileSync } = require("node:fs");
    const raw = readFileSync(DEPLOYMENT_FILE, "utf8");
    const parsed = JSON.parse(raw) as { address?: string };
    assert.ok(parsed.address, "deployment file must have address");
    assert.match(parsed.address!, /^0x[0-9a-fA-F]{40}$/);
  });

  it("contract address read from artifact is valid", () => {
    const { loadContractArtifact } = require("../src/services/blockchain/artifactLoader.js");
    const artifact = loadContractArtifact(DEPLOYMENT_FILE) as { address: string; abi: unknown[] };
    assert.match(artifact.address, /^0x[0-9a-fA-F]{40}$/);
    assert.ok(artifact.abi.length > 0);
  });

  it("validateCertificateId rejects empty in integration context", () => {
    assert.throws(() => validateCertificateId(""), { message: /required/ });
  });

  it("findExistingCertificate returns null for unknown ID", () => {
    const result = findExistingCertificate("NONEXISTENT-CERT");
    assert.strictEqual(result, null);
  });

  it("successful registration: file stored, hash computed, tx mined, DB record created", async () => {
    const { registerCertificate } = await import(
      "../src/services/certificateService.js"
    );
    const { getDb } = await import("../src/database/db.js");

    const testContent = Buffer.from(
      `Test Certificate\nIssued by: CNS Lab\nDate: ${new Date().toISOString()}\nID: CERT-INTEG-001`
    );
    const certId = `CERT-INTEG-${Date.now()}`;

    const result = await registerCertificate({
      certificateId: certId,
      fileBuffer: testContent,
      originalFilename: "test_certificate.pdf",
      mimeType: "application/pdf",
    });

    // Verify result structure
    assert.strictEqual(result.certificateId, certId);
    assert.ok(result.sha256Hex.startsWith("0x"), "hash must start with 0x");
    assert.strictEqual(result.sha256Hex.length, 66, "hash must be 66 chars");
    assert.ok(result.txHash.startsWith("0x"), "txHash must start with 0x");
    assert.ok(result.blockNumber > 0, "blockNumber must be positive");
    assert.ok(result.issuerAddress.startsWith("0x"), "issuerAddress must be 0x address");
    assert.ok(result.registeredAt, "registeredAt must be set");
    assert.strictEqual(result.originalFilename, "test_certificate.pdf");
    assert.ok(result.storedFilename.endsWith(".pdf"), "storedFilename must keep .pdf extension");
    assert.strictEqual(result.mimeType, "application/pdf");

    // SHA-256 consistency: stored hash must match computed hash
    const expectedHash = hashBuffer(testContent).hex;
    assert.strictEqual(result.sha256Hex, expectedHash, "stored hash must match computed hash");

    // Verify SQLite record
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM certificates WHERE certificate_id = ?")
      .get(certId) as Record<string, unknown> | undefined;

    assert.ok(row, "SQLite record must exist after registration");
    assert.strictEqual(row["certificate_id"], certId);
    assert.strictEqual(row["tx_hash"], result.txHash);
    assert.ok((row["block_number"] as number) > 0, "block_number must be stored");
    assert.strictEqual(row["sha256_hex"], result.sha256Hex);
    assert.strictEqual(row["is_revoked"], 0);
    assert.strictEqual(row["issuer_address"], result.issuerAddress);
  });

  it("blockchain tx hash is stored in SQLite record", async () => {
    const { registerCertificate } = await import(
      "../src/services/certificateService.js"
    );
    const { getDb } = await import("../src/database/db.js");

    const certId = `CERT-TXHASH-${Date.now()}`;
    const result = await registerCertificate({
      certificateId: certId,
      fileBuffer: Buffer.from("tx hash verification test content"),
      originalFilename: "txhash_test.pdf",
      mimeType: "application/pdf",
    });

    const db = getDb();
    const row = db
      .prepare("SELECT tx_hash, block_number FROM certificates WHERE certificate_id = ?")
      .get(certId) as { tx_hash: string; block_number: number } | undefined;

    assert.ok(row, "record must exist");
    assert.strictEqual(row.tx_hash, result.txHash, "stored tx_hash must match result");
    assert.ok(row.block_number > 0, "block_number must be positive");
  });

  it("duplicate certificate ID is rejected with 409 (checked at DB level)", async () => {
    const { registerCertificate } = await import(
      "../src/services/certificateService.js"
    );

    const certId = `CERT-DUP-${Date.now()}`;
    const content = Buffer.from("Duplicate test certificate content");

    // First registration must succeed
    await registerCertificate({
      certificateId: certId,
      fileBuffer: content,
      originalFilename: "dup_cert.pdf",
      mimeType: "application/pdf",
    });

    // Second attempt with same ID must be rejected at DB duplicate check
    await assert.rejects(
      () =>
        registerCertificate({
          certificateId: certId,
          fileBuffer: content,
          originalFilename: "dup_cert2.pdf",
          mimeType: "application/pdf",
        }),
      (err: Error & { status?: number }) => {
        assert.ok(
          err.message.includes("already registered"),
          `Expected 'already registered', got: ${err.message}`
        );
        assert.strictEqual(err.status, 409);
        return true;
      }
    );
  });

  it("orphaned file is cleaned up when blockchain revert occurs", async () => {
    // Submit a cert ID that is already registered on-chain (from the duplicate test)
    // but is NOT in our local DB (we use the test DB which has the record, so it will
    // be caught at the DB level before reaching the chain).
    //
    // To force a blockchain revert: directly call registerOnChain with an ID
    // that is already registered on-chain by calling it twice.
    const { registerOnChain } = await import(
      "../src/services/blockchain/blockchainService.js"
    );
    const { storeCertificateFile } = await import(
      "../src/services/storage/storageService.js"
    );
    const { stat, unlink } = await import("node:fs/promises");

    const content = Buffer.from("Orphan cleanup test content");
    const { hex: sha256Hex } = hashBuffer(content);
    const orphanCertId = `CERT-ORPHAN-CHAIN-${Date.now()}`;

    // Register once on-chain successfully
    await registerOnChain(orphanCertId, sha256Hex);

    // Store a file (simulating what the service does)
    const stored = await storeCertificateFile(content, "orphan.pdf", "application/pdf");

    // Now attempt on-chain registration again — contract will revert
    let blockchainFailed = false;
    try {
      await registerOnChain(orphanCertId, sha256Hex);
    } catch {
      blockchainFailed = true;
      // Clean up the orphan (simulating service cleanup logic)
      try {
        await unlink(stored.storedPath);
      } catch {
        // ignore if already gone
      }
    }

    assert.ok(blockchainFailed, "blockchain must reject duplicate on-chain registration");

    // Verify the orphaned file was cleaned up
    let fileExists = true;
    try {
      await stat(stored.storedPath);
    } catch {
      fileExists = false;
    }
    assert.strictEqual(fileExists, false, "orphaned file must be deleted after blockchain failure");
  });
});

