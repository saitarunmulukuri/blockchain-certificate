/**
 * password.test.ts
 *
 * Unit tests for the scrypt password hashing service.
 *
 * Tests run without a database — passwordService has no DB dependency.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from "../src/services/auth/passwordService.js";

// ---------------------------------------------------------------------------
// validatePasswordStrength
// ---------------------------------------------------------------------------

describe("passwordService — validatePasswordStrength", () => {
  it("accepts a password that meets minimum length", () => {
    assert.doesNotThrow(() =>
      validatePasswordStrength("a".repeat(PASSWORD_MIN_LENGTH))
    );
  });

  it("accepts a password at maximum length", () => {
    assert.doesNotThrow(() =>
      validatePasswordStrength("a".repeat(PASSWORD_MAX_LENGTH))
    );
  });

  it("rejects a password that is too short", () => {
    assert.throws(
      () => validatePasswordStrength("a".repeat(PASSWORD_MIN_LENGTH - 1)),
      /at least/i
    );
  });

  it("rejects a password that exceeds maximum length", () => {
    assert.throws(
      () => validatePasswordStrength("a".repeat(PASSWORD_MAX_LENGTH + 1)),
      /must not exceed/i
    );
  });

  it("rejects a non-string password", () => {
    assert.throws(() => validatePasswordStrength(12345678), /must be a string/i);
  });

  it("rejects null", () => {
    assert.throws(() => validatePasswordStrength(null), /must be a string/i);
  });
});

// ---------------------------------------------------------------------------
// hashPassword
// ---------------------------------------------------------------------------

describe("passwordService — hashPassword", () => {
  it("returns a string in the expected format (N$r$p$salt$key)", async () => {
    const hash = await hashPassword("CorrectHorse1");
    const parts = hash.split("$");
    assert.strictEqual(parts.length, 5, "Hash must have 5 '$'-separated parts");
  });

  it("produces a non-trivial output (not the same as the input)", async () => {
    const password = "CorrectHorse1";
    const hash = await hashPassword(password);
    assert.notStrictEqual(hash, password);
  });

  it("produces different hashes for the same password (salted)", async () => {
    const password = "CorrectHorse1";
    const hash1 = await hashPassword(password);
    const hash2 = await hashPassword(password);
    assert.notStrictEqual(
      hash1,
      hash2,
      "Each hash should use a unique random salt"
    );
  });

  it("encodes the scrypt parameters in the hash", async () => {
    const hash = await hashPassword("CorrectHorse1");
    const [N, r, p] = hash.split("$");
    assert.ok(Number(N) > 0, "N must be positive");
    assert.ok(Number(r) > 0, "r must be positive");
    assert.ok(Number(p) > 0, "p must be positive");
  });

  it("throws when the password is too short", async () => {
    await assert.rejects(
      () => hashPassword("short"),
      /at least/i
    );
  });
});

// ---------------------------------------------------------------------------
// verifyPassword
// ---------------------------------------------------------------------------

describe("passwordService — verifyPassword", () => {
  it("returns true when the correct password is supplied", async () => {
    const password = "CorrectHorse1";
    const hash = await hashPassword(password);
    const result = await verifyPassword(password, hash);
    assert.strictEqual(result, true);
  });

  it("returns false when an incorrect password is supplied", async () => {
    const hash = await hashPassword("CorrectHorse1");
    const result = await verifyPassword("WrongPassword1", hash);
    assert.strictEqual(result, false);
  });

  it("returns false for an empty password", async () => {
    const hash = await hashPassword("CorrectHorse1");
    const result = await verifyPassword("", hash);
    assert.strictEqual(result, false);
  });

  it("returns false when the password differs by one character", async () => {
    const hash = await hashPassword("CorrectHorse1");
    const result = await verifyPassword("CorrectHorse2", hash);
    assert.strictEqual(result, false);
  });

  it("treats the password as case-sensitive", async () => {
    const hash = await hashPassword("CorrectHorse1");
    const result = await verifyPassword("correcthorse1", hash);
    assert.strictEqual(result, false);
  });

  it("throws for a malformed stored hash", async () => {
    await assert.rejects(
      () => verifyPassword("CorrectHorse1", "not-a-valid-hash"),
      /Invalid stored hash format/i
    );
  });

  it("round-trips a password with special characters", async () => {
    const password = "P@ssw0rd!#$%^&*()";
    const hash = await hashPassword(password);
    assert.strictEqual(await verifyPassword(password, hash), true);
    assert.strictEqual(await verifyPassword(password + "x", hash), false);
  });
});
