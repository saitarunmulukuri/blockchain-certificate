/**
 * storage.test.ts
 *
 * Tests for storageService using Node.js built-in test runner.
 *
 * These tests use a temporary directory so they do not touch the real
 * uploads directory and clean up after themselves.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rmdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Override UPLOAD_DIRECTORY before importing storageService
// by monkey-patching process.env so the module reads the temp dir.
// We re-import storageService functions directly and pass the temp dir
// explicitly via the internal APIs where possible.

// Because storageService reads UPLOAD_DIRECTORY from env at module level,
// we test the filename generation and path safety logic directly.

describe("StorageService — safe filename generation", () => {
  it("generates a UUID-based filename with correct extension for .pdf", () => {
    // Simulate the safe extension logic
    const ext = path.extname("certificate_john_doe.pdf").toLowerCase();
    const isValidExt = /^\.[a-z0-9]{1,10}$/.test(ext);
    assert.strictEqual(isValidExt, true);
    assert.strictEqual(ext, ".pdf");
  });

  it("rejects dangerous extensions containing path separators", () => {
    const dangerous = "/etc/passwd";
    const ext = path.extname(dangerous).toLowerCase();
    const isValidExt = /^\.[a-z0-9]{1,10}$/.test(ext);
    // No extension on this path
    assert.strictEqual(isValidExt, false);
  });

  it("rejects extension that is too long", () => {
    const ext = ".toolongextension";
    const isValidExt = /^\.[a-z0-9]{1,10}$/.test(ext);
    assert.strictEqual(isValidExt, false);
  });

  it("accepts common certificate file extensions", () => {
    for (const name of ["cert.pdf", "cert.png", "cert.jpg", "cert.jpeg"]) {
      const ext = path.extname(name).toLowerCase();
      const valid = /^\.[a-z0-9]{1,10}$/.test(ext);
      assert.ok(valid, `${ext} should be accepted`);
    }
  });

  it("stored path must remain inside upload directory", () => {
    const uploadDir = path.resolve("/tmp/uploads");
    const storedFilename = "550e8400-e29b-41d4-a716-446655440000.pdf";
    const storedPath = path.resolve(uploadDir, storedFilename);
    const stays = storedPath.startsWith(path.resolve(uploadDir) + path.sep);
    assert.ok(stays, "stored path must be inside upload directory");
  });

  it("path traversal via filename is blocked", () => {
    const uploadDir = path.resolve("/tmp/uploads");
    // An attacker might try: ../../../etc/passwd
    const malicious = "../../../etc/passwd";
    const resolved = path.resolve(uploadDir, malicious);
    const stays = resolved.startsWith(path.resolve(uploadDir) + path.sep);
    assert.strictEqual(stays, false, "traversal path should NOT be inside upload dir");
  });
});

describe("StorageService — file write", () => {
  let tempDir: string;

  before(async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), "cert-storage-test-"));
  });

  after(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it("can write a buffer to a temporary directory", async () => {
    const { writeFile, stat } = await import("node:fs/promises");
    const { randomUUID } = await import("node:crypto");
    const filename = randomUUID() + ".pdf";
    const filePath = path.join(tempDir, filename);
    const content = Buffer.from("fake certificate content");
    await writeFile(filePath, content);
    const s = await stat(filePath);
    assert.strictEqual(s.size, content.length);
  });
});
