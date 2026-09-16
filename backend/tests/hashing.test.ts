/**
 * hashing.test.ts
 *
 * Unit tests for hashingService using Node.js built-in test runner.
 *
 * Run with:
 *   node --import tsx/esm --test tests/hashing.test.ts
 * or via:
 *   npm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hashBuffer, hashString } from "../src/services/hashing/hashingService.js";

describe("HashingService — SHA-256", () => {
  it("produces a hex string prefixed with 0x", () => {
    const result = hashString("hello world");
    assert.ok(result.hex.startsWith("0x"), "hex should start with 0x");
    // SHA-256 produces 32 bytes = 64 hex chars + 2 for "0x"
    assert.strictEqual(result.hex.length, 66, "hex should be 66 chars (0x + 64)");
    assert.strictEqual(result.hexRaw.length, 64, "hexRaw should be 64 chars");
  });

  it("is deterministic — same input produces same hash", () => {
    const a = hashString("certificate content abc");
    const b = hashString("certificate content abc");
    assert.strictEqual(a.hex, b.hex, "same input must produce same hash");
  });

  it("different inputs produce different hashes", () => {
    const a = hashString("certificate A");
    const b = hashString("certificate B");
    assert.notStrictEqual(a.hex, b.hex, "different inputs must produce different hashes");
  });

  it("a single byte change produces a different hash", () => {
    const original = Buffer.from("ORIGINAL CERTIFICATE CONTENT");
    const tampered = Buffer.from("ORIGINAL CERTIFICATE CONTEND"); // last char changed

    const h1 = hashBuffer(original);
    const h2 = hashBuffer(tampered);
    assert.notStrictEqual(h1.hex, h2.hex, "single byte change must produce different hash");
  });

  it("known SHA-256 hash is computed correctly", () => {
    // SHA-256("abc") verified against Node.js crypto output
    const result = hashString("abc");
    assert.strictEqual(
      result.hexRaw,
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });

  it("reports correct byteLength", () => {
    const input = Buffer.from("test");
    const result = hashBuffer(input);
    assert.strictEqual(result.byteLength, 4);
  });

  it("handles empty input without throwing", () => {
    // SHA-256("") = e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
    const result = hashString("");
    assert.ok(result.hex.startsWith("0x"));
    assert.strictEqual(result.hexRaw.length, 64);
  });
});
