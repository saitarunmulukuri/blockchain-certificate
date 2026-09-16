/**
 * jwtService.ts
 *
 * Secure JWT issuance and verification using Node.js native crypto APIs.
 *
 * Design constraints:
 * ─────────────────────────────────────────────────────────────────────
 * - Uses ONLY Node.js native crypto (node:crypto createHmac, timingSafeEqual).
 * - Algorithm: HS256 (HMAC with SHA-256).
 * - No external jsonwebtoken or similar dependencies.
 * - Secret obtained exclusively from centralized env configuration.
 * - Enforces standard JWT structure: base64url(header).base64url(payload).base64url(signature).
 * - Rejects expired tokens, malformed tokens, algorithm 'none', and signature mismatches.
 * - Timing-safe signature comparison to prevent timing side-channel attacks.
 * ─────────────────────────────────────────────────────────────────────
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { getJwtSecret, JWT_EXPIRES_IN } from "../../config/env.js";
import {
  AuthTokenPayload,
  UserRole,
  isValidUserRole,
} from "../../types/auth.js";

// ---------------------------------------------------------------------------
// Constants & Header
// ---------------------------------------------------------------------------

/** Standard HS256 JWT Header */
const JWT_HEADER = {
  alg: "HS256",
  typ: "JWT",
} as const;

/** Pre-encoded base64url representation of the static HS256 header */
const ENCODED_HEADER = Buffer.from(JSON.stringify(JWT_HEADER)).toString("base64url");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Encode a string or Buffer to base64url format.
 */
export function base64urlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

/**
 * Decode a base64url string to UTF-8.
 */
export function base64urlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

/**
 * Parse human-readable duration strings into seconds.
 *
 * Supported formats:
 *  - "30s"   -> 30
 *  - "15m"   -> 900
 *  - "24h"   -> 86400
 *  - "7d"    -> 604800
 *  - "3600"  -> 3600
 *
 * Falls back to 86400 (24h) if format is invalid.
 */
export function parseDurationToSeconds(duration: string): number {
  if (!duration || typeof duration !== "string") {
    return 86400; // default 24h
  }

  const trimmed = duration.trim();
  const match = /^(\d+)\s*([smhd]?)$/i.exec(trimmed);
  if (!match) {
    const parsed = parseInt(trimmed, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 86400;
  }

  const value = parseInt(match[1]!, 10);
  const unit = (match[2] ?? "").toLowerCase();

  switch (unit) {
    case "s":
      return value;
    case "m":
      return value * 60;
    case "h":
      return value * 3600;
    case "d":
      return value * 86400;
    default:
      return value; // raw seconds
  }
}

/**
 * Resolve the signing secret from centralized configuration.
 * Throws an Error if no secret is configured.
 */
function resolveSecret(): string {
  const secret = getJwtSecret();
  if (!secret || secret.trim().length === 0) {
    throw new Error(
      "[jwtService] JWT_SECRET is not configured. Set JWT_SECRET in environment."
    );
  }
  return secret;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Sign and issue a new HS256 JWT for an authenticated user.
 *
 * @param claims  - User identity claims (sub, username, role)
 * @param options - Optional override for token expiration window
 * @returns Signed compact JWT string: `<header>.<payload>.<signature>`
 */
export function signToken(
  claims: {
    sub: number;
    username: string;
    role: UserRole;
  },
  options?: {
    expiresIn?: string;
  }
): string {
  const secret = resolveSecret();

  if (!isValidUserRole(claims.role)) {
    throw new Error(`[jwtService] Invalid user role '${claims.role}'.`);
  }

  if (typeof claims.sub !== "number" || !Number.isInteger(claims.sub) || claims.sub <= 0) {
    throw new Error(`[jwtService] Invalid subject ID '${claims.sub}'. Must be positive integer.`);
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const durationStr = options?.expiresIn ?? JWT_EXPIRES_IN;
  const lifetimeSeconds = parseDurationToSeconds(durationStr);

  const payload: AuthTokenPayload = {
    sub: claims.sub,
    username: claims.username,
    role: claims.role,
    iat: nowSeconds,
    exp: nowSeconds + lifetimeSeconds,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signingInput = `${ENCODED_HEADER}.${encodedPayload}`;

  const signature = createHmac("sha256", secret)
    .update(signingInput)
    .digest("base64url");

  return `${signingInput}.${signature}`;
}

/**
 * Verify and decode an HS256 JWT string.
 *
 * Security checks enforced:
 *  1. Format check (exactly 3 dot-separated parts)
 *  2. Header validation (alg === 'HS256', typ === 'JWT')
 *  3. Cryptographic signature check (HMAC-SHA256, constant-time comparison)
 *  4. Expiration validation (exp >= current timestamp)
 *  5. Claim structure validation (sub, username, role, iat, exp)
 *
 * @param token - Compact JWT string
 * @returns Validated AuthTokenPayload
 * @throws Error with descriptive security message if token is invalid or expired
 */
export function verifyToken(token: string): AuthTokenPayload {
  if (typeof token !== "string" || token.trim().length === 0) {
    throw Object.assign(new Error("Token must be a non-empty string."), {
      status: 401,
      code: "TOKEN_INVALID",
    });
  }

  const parts = token.trim().split(".");
  if (parts.length !== 3) {
    throw Object.assign(new Error("Malformed token structure."), {
      status: 401,
      code: "TOKEN_MALFORMED",
    });
  }

  const [headerB64, payloadB64, signatureB64] = parts as [string, string, string];

  // 1. Verify Header
  let header: Record<string, unknown>;
  try {
    const headerJson = Buffer.from(headerB64, "base64url").toString("utf8");
    header = JSON.parse(headerJson) as Record<string, unknown>;
  } catch {
    throw Object.assign(new Error("Invalid token header encoding."), {
      status: 401,
      code: "TOKEN_HEADER_INVALID",
    });
  }

  if (header["alg"] !== "HS256") {
    throw Object.assign(
      new Error(`Unsupported algorithm '${String(header["alg"])}'. Only HS256 is accepted.`),
      { status: 401, code: "UNSUPPORTED_ALGORITHM" }
    );
  }

  if (header["typ"] !== "JWT") {
    throw Object.assign(
      new Error(`Unsupported token type '${String(header["typ"])}'. Only JWT is accepted.`),
      { status: 401, code: "UNSUPPORTED_TOKEN_TYPE" }
    );
  }

  // 2. Cryptographically verify signature using constant-time comparison
  const secret = resolveSecret();
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSignatureBuffer = createHmac("sha256", secret)
    .update(signingInput)
    .digest();

  let actualSignatureBuffer: Buffer;
  try {
    actualSignatureBuffer = Buffer.from(signatureB64, "base64url");
  } catch {
    throw Object.assign(new Error("Invalid signature encoding."), {
      status: 401,
      code: "SIGNATURE_INVALID",
    });
  }

  if (
    actualSignatureBuffer.length !== expectedSignatureBuffer.length ||
    !timingSafeEqual(expectedSignatureBuffer, actualSignatureBuffer)
  ) {
    throw Object.assign(new Error("Invalid token signature."), {
      status: 401,
      code: "SIGNATURE_MISMATCH",
    });
  }

  // 3. Parse and validate Payload
  let payload: Record<string, unknown>;
  try {
    const payloadJson = Buffer.from(payloadB64, "base64url").toString("utf8");
    payload = JSON.parse(payloadJson) as Record<string, unknown>;
  } catch {
    throw Object.assign(new Error("Invalid token payload encoding."), {
      status: 401,
      code: "TOKEN_PAYLOAD_INVALID",
    });
  }

  // 4. Validate Claims
  if (typeof payload["sub"] !== "number" || !Number.isInteger(payload["sub"])) {
    throw Object.assign(new Error("Token subject ('sub') must be a numeric user ID."), {
      status: 401,
      code: "CLAIM_INVALID",
    });
  }

  if (typeof payload["username"] !== "string" || payload["username"].length === 0) {
    throw Object.assign(new Error("Token 'username' claim must be a non-empty string."), {
      status: 401,
      code: "CLAIM_INVALID",
    });
  }

  if (!isValidUserRole(payload["role"])) {
    throw Object.assign(new Error(`Invalid token role claim '${String(payload["role"])}'.`), {
      status: 401,
      code: "CLAIM_INVALID",
    });
  }

  if (typeof payload["exp"] !== "number") {
    throw Object.assign(new Error("Token 'exp' claim is required."), {
      status: 401,
      code: "CLAIM_INVALID",
    });
  }

  if (typeof payload["iat"] !== "number") {
    throw Object.assign(new Error("Token 'iat' claim is required."), {
      status: 401,
      code: "CLAIM_INVALID",
    });
  }

  // 5. Expiration Check
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (payload["exp"] < nowSeconds) {
    throw Object.assign(
      new Error(`Token expired at ${new Date(payload["exp"] * 1000).toISOString()}.`),
      { status: 401, code: "TOKEN_EXPIRED" }
    );
  }

  return {
    sub: payload["sub"],
    username: payload["username"],
    role: payload["role"],
    iat: payload["iat"],
    exp: payload["exp"],
  };
}

/**
 * Decode a token's header and payload without verifying the signature.
 * Useful for debugging or inspecting expired tokens.
 * NEVER trust unverified payloads for authorization decisions.
 */
export function decodeToken(
  token: string
): { header: Record<string, unknown>; payload: Record<string, unknown> } | null {
  try {
    const parts = token.trim().split(".");
    if (parts.length !== 3) return null;
    const header = JSON.parse(Buffer.from(parts[0]!, "base64url").toString("utf8")) as Record<string, unknown>;
    const payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as Record<string, unknown>;
    return { header, payload };
  } catch {
    return null;
  }
}
