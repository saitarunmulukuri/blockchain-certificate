/**
 * jwt.test.ts
 *
 * Comprehensive tests for the native Node.js HS256 JWT service:
 *   - Token issuance and format
 *   - Claims structure and typing
 *   - Cryptographic signature generation and constant-time verification
 *   - Expiration validation and custom durations
 *   - Tampering detection (modified payload, modified signature, forged secrets)
 *   - Rejection of malformed tokens and algorithm "none"
 *   - Security invariants (no password information in tokens)
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  signToken,
  verifyToken,
  decodeToken,
  parseDurationToSeconds,
  base64urlEncode,
  base64urlDecode,
} from "../src/services/auth/jwtService.js";
import { UserRole } from "../src/types/auth.js";

const TEST_SECRET = "test-jwt-secret-key-at-least-32-chars-long-for-testing!!";

describe("jwtService — core functionality", () => {
  before(() => {
    process.env["JWT_SECRET"] = TEST_SECRET;
  });

  // -------------------------------------------------------------------------
  // Token generation & structure
  // -------------------------------------------------------------------------

  it("generates a valid 3-part compact JWT string (header.payload.signature)", () => {
    const token = signToken({
      sub: 1,
      username: "alice",
      role: "ISSUER",
    });

    assert.strictEqual(typeof token, "string");
    const parts = token.split(".");
    assert.strictEqual(parts.length, 3, "JWT must consist of exactly 3 dot-separated parts");
    assert.ok(parts[0]!.length > 0);
    assert.ok(parts[1]!.length > 0);
    assert.ok(parts[2]!.length > 0);
  });

  it("header specifies HS256 algorithm and JWT type", () => {
    const token = signToken({
      sub: 1,
      username: "alice",
      role: "ISSUER",
    });

    const [headerB64] = token.split(".") as [string, string, string];
    const headerJson = Buffer.from(headerB64, "base64url").toString("utf8");
    const header = JSON.parse(headerJson) as { alg: string; typ: string };

    assert.strictEqual(header.alg, "HS256");
    assert.strictEqual(header.typ, "JWT");
  });

  it("payload contains expected claims (sub, username, role, iat, exp)", () => {
    const beforeTime = Math.floor(Date.now() / 1000);
    const token = signToken({
      sub: 42,
      username: "bob",
      role: "VERIFIER",
    });
    const afterTime = Math.floor(Date.now() / 1000);

    const [, payloadB64] = token.split(".") as [string, string, string];
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      sub: number;
      username: string;
      role: string;
      iat: number;
      exp: number;
    };

    assert.strictEqual(payload.sub, 42);
    assert.strictEqual(payload.username, "bob");
    assert.strictEqual(payload.role, "VERIFIER");
    assert.ok(payload.iat >= beforeTime && payload.iat <= afterTime);
    assert.ok(payload.exp > payload.iat);
  });

  it("token does NOT expose password, passwordHash, or credentials", () => {
    const token = signToken({
      sub: 1,
      username: "admin",
      role: "ADMIN",
    });

    const [, payloadB64] = token.split(".") as [string, string, string];
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Record<string, unknown>;

    assert.strictEqual("password" in payload, false);
    assert.strictEqual("passwordHash" in payload, false);
    assert.strictEqual("salt" in payload, false);
    assert.strictEqual("privateKey" in payload, false);
  });

  // -------------------------------------------------------------------------
  // Signature verification & claims recovery
  // -------------------------------------------------------------------------

  it("successfully verifies valid JWT and returns typed payload", () => {
    const token = signToken({
      sub: 10,
      username: "charlie",
      role: "ADMIN",
    });

    const verified = verifyToken(token);
    assert.strictEqual(verified.sub, 10);
    assert.strictEqual(verified.username, "charlie");
    assert.strictEqual(verified.role, "ADMIN");
    assert.ok(typeof verified.iat === "number");
    assert.ok(typeof verified.exp === "number");
  });

  it("issues different identities for different users", () => {
    const token1 = signToken({ sub: 1, username: "user1", role: "ISSUER" });
    const token2 = signToken({ sub: 2, username: "user2", role: "VERIFIER" });

    const payload1 = verifyToken(token1);
    const payload2 = verifyToken(token2);

    assert.strictEqual(payload1.sub, 1);
    assert.strictEqual(payload1.username, "user1");
    assert.strictEqual(payload1.role, "ISSUER");

    assert.strictEqual(payload2.sub, 2);
    assert.strictEqual(payload2.username, "user2");
    assert.strictEqual(payload2.role, "VERIFIER");

    assert.notStrictEqual(token1, token2);
  });

  it("preserves each distinct role (ADMIN, ISSUER, VERIFIER)", () => {
    const roles: UserRole[] = ["ADMIN", "ISSUER", "VERIFIER"];
    for (const role of roles) {
      const token = signToken({ sub: 1, username: `user_${role}`, role });
      const verified = verifyToken(token);
      assert.strictEqual(verified.role, role);
    }
  });

  // -------------------------------------------------------------------------
  // Tampering detection
  // -------------------------------------------------------------------------

  it("rejects token when payload has been tampered with (e.g. role elevation)", () => {
    const token = signToken({ sub: 5, username: "mallory", role: "VERIFIER" });
    const [h, p, s] = token.split(".") as [string, string, string];

    // Attacker modifies payload to elevate to ADMIN
    const payload = JSON.parse(base64urlDecode(p)) as Record<string, unknown>;
    payload["role"] = "ADMIN";
    const forgedPayloadB64 = base64urlEncode(JSON.stringify(payload));
    const tamperedToken = `${h}.${forgedPayloadB64}.${s}`;

    assert.throws(() => verifyToken(tamperedToken), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "SIGNATURE_MISMATCH");
      return true;
    });
  });

  it("rejects token when signature has been modified", () => {
    const token = signToken({ sub: 1, username: "alice", role: "ISSUER" });
    const [h, p, s] = token.split(".") as [string, string, string];

    // Alter the FIRST character of the signature.
    // In base64url, the first character is always significant (never padding),
    // so this reliably changes the decoded signature bytes.
    const firstChar = s.charAt(0);
    const replacementChar = firstChar === "a" ? "b" : "a";
    const corruptedSig = replacementChar + s.slice(1);
    const tamperedToken = `${h}.${p}.${corruptedSig}`;

    assert.throws(() => verifyToken(tamperedToken), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "SIGNATURE_MISMATCH");
      return true;
    });
  });


  it("rejects token signed with a different secret", () => {
    const otherSecret = "completely-different-signing-secret-1234567890!!";
    const header = base64urlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const now = Math.floor(Date.now() / 1000);
    const payload = base64urlEncode(
      JSON.stringify({
        sub: 1,
        username: "alice",
        role: "ADMIN",
        iat: now,
        exp: now + 3600,
      })
    );
    const forgedSignature = createHmac("sha256", otherSecret)
      .update(`${header}.${payload}`)
      .digest("base64url");
    const forgedToken = `${header}.${payload}.${forgedSignature}`;

    assert.throws(() => verifyToken(forgedToken), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "SIGNATURE_MISMATCH");
      return true;
    });
  });

  it("rejects unsigned tokens with algorithm 'none'", () => {
    const header = base64urlEncode(JSON.stringify({ alg: "none", typ: "JWT" }));
    const now = Math.floor(Date.now() / 1000);
    const payload = base64urlEncode(
      JSON.stringify({
        sub: 1,
        username: "hacker",
        role: "ADMIN",
        iat: now,
        exp: now + 3600,
      })
    );
    const unsignedToken = `${header}.${payload}.`;

    assert.throws(() => verifyToken(unsignedToken), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "UNSUPPORTED_ALGORITHM");
      return true;
    });
  });

  // -------------------------------------------------------------------------
  // Malformed tokens
  // -------------------------------------------------------------------------

  it("rejects non-string or empty input", () => {
    assert.throws(() => verifyToken(""), { message: /non-empty string/i });
    assert.throws(() => verifyToken("   "), { message: /non-empty string/i });
    // @ts-expect-error test runtime type rejection
    assert.throws(() => verifyToken(null), { message: /non-empty string/i });
  });

  it("rejects token without 3 dot-separated segments", () => {
    assert.throws(() => verifyToken("header.payload"), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "TOKEN_MALFORMED");
      return true;
    });

    assert.throws(() => verifyToken("part1.part2.part3.part4"), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "TOKEN_MALFORMED");
      return true;
    });
  });

  it("rejects token with invalid header JSON", () => {
    const badHeader = base64urlEncode("not-valid-json");
    const token = `${badHeader}.${base64urlEncode("{}")}.signature`;
    assert.throws(() => verifyToken(token), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "TOKEN_HEADER_INVALID");
      return true;
    });
  });

  it("rejects token with unsupported typ in header", () => {
    const badTypHeader = base64urlEncode(JSON.stringify({ alg: "HS256", typ: "NOT_JWT" }));
    const token = `${badTypHeader}.${base64urlEncode("{}")}.signature`;
    assert.throws(() => verifyToken(token), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "UNSUPPORTED_TOKEN_TYPE");
      return true;
    });
  });

  it("rejects token with invalid payload JSON", () => {
    const validHeader = base64urlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const badPayload = base64urlEncode("not-valid-json");
    const sig = createHmac("sha256", TEST_SECRET)
      .update(`${validHeader}.${badPayload}`)
      .digest("base64url");
    const token = `${validHeader}.${badPayload}.${sig}`;

    assert.throws(() => verifyToken(token), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "TOKEN_PAYLOAD_INVALID");
      return true;
    });
  });

  // -------------------------------------------------------------------------
  // Expiration
  // -------------------------------------------------------------------------

  it("rejects expired token", () => {
    // Manually create a token expired 10 seconds ago
    const header = base64urlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const now = Math.floor(Date.now() / 1000);
    const payload = base64urlEncode(
      JSON.stringify({
        sub: 1,
        username: "alice",
        role: "ISSUER",
        iat: now - 3600,
        exp: now - 10, // expired in the past
      })
    );
    const sig = createHmac("sha256", TEST_SECRET)
      .update(`${header}.${payload}`)
      .digest("base64url");
    const expiredToken = `${header}.${payload}.${sig}`;

    assert.throws(() => verifyToken(expiredToken), (err: Error & { code?: string }) => {
      assert.strictEqual(err.code, "TOKEN_EXPIRED");
      return true;
    });
  });

  it("supports custom expiresIn options ('1h', '7d', '30s')", () => {
    const token1h = signToken({ sub: 1, username: "u1", role: "VERIFIER" }, { expiresIn: "1h" });
    const payload1h = verifyToken(token1h);
    assert.strictEqual(payload1h.exp - payload1h.iat, 3600);

    const token7d = signToken({ sub: 2, username: "u2", role: "ADMIN" }, { expiresIn: "7d" });
    const payload7d = verifyToken(token7d);
    assert.strictEqual(payload7d.exp - payload7d.iat, 604800);

    const token30s = signToken({ sub: 3, username: "u3", role: "ISSUER" }, { expiresIn: "30s" });
    const payload30s = verifyToken(token30s);
    assert.strictEqual(payload30s.exp - payload30s.iat, 30);
  });

  // -------------------------------------------------------------------------
  // Duration parser
  // -------------------------------------------------------------------------

  it("parseDurationToSeconds parses various units correctly", () => {
    assert.strictEqual(parseDurationToSeconds("45s"), 45);
    assert.strictEqual(parseDurationToSeconds("15m"), 900);
    assert.strictEqual(parseDurationToSeconds("2h"), 7200);
    assert.strictEqual(parseDurationToSeconds("3d"), 259200);
    assert.strictEqual(parseDurationToSeconds("1800"), 1800);
    assert.strictEqual(parseDurationToSeconds("invalid"), 86400); // default
  });

  // -------------------------------------------------------------------------
  // decodeToken (unverified inspector)
  // -------------------------------------------------------------------------

  it("decodeToken extracts header and payload without verifying signature", () => {
    const token = signToken({ sub: 99, username: "dave", role: "VERIFIER" });
    const decoded = decodeToken(token);

    assert.ok(decoded);
    assert.strictEqual(decoded.header["alg"], "HS256");
    assert.strictEqual(decoded.payload["sub"], 99);
    assert.strictEqual(decoded.payload["username"], "dave");
  });

  it("decodeToken returns null for malformed tokens", () => {
    assert.strictEqual(decodeToken("bad-token"), null);
    assert.strictEqual(decodeToken("a.b"), null);
  });
});
