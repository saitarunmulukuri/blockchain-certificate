/**
 * passwordService.ts
 *
 * Secure password hashing and verification using Node.js native crypto.scrypt.
 *
 * Why scrypt?
 * ─────────────────────────────────────────────────────────────────────
 * scrypt is a memory-hard KDF designed to resist brute-force attacks even
 * from specialised hardware (ASICs/GPUs). It is:
 *  - Built into Node.js (no external package required)
 *  - Memory-hard (configurable via N, r, p parameters)
 *  - Industry-standard for password storage alongside bcrypt/argon2
 *
 * Hash format:  <N>$<r>$<p>$<saltHex>$<derivedKeyHex>
 *
 * Parameters (OWASP-recommended minimum):
 *  N = 16384 (cost factor / iterations)
 *  r = 8     (block size)
 *  p = 1     (parallelisation factor)
 *  keyLen = 64 bytes (512-bit output)
 *  saltLen = 32 bytes (256-bit random salt)
 *
 * Security constraints:
 *  - Password length: 8–72 characters (bcrypt-compatible upper bound)
 *  - Password is validated before hashing
 *  - Salt is cryptographically random per hash call
 *  - Comparison is timing-safe (crypto.timingSafeEqual)
 * ─────────────────────────────────────────────────────────────────────
 */

import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Promise wrapper for crypto.scrypt that correctly forwards the options object.
 * We cannot use promisify here because TypeScript's overload resolution for the
 * 4-argument form (password, salt, keylen, options, callback) does not work
 * cleanly with promisify's generic signature.
 */
function scryptAsync(
  password: string | Buffer,
  salt: string | Buffer,
  keyLen: number,
  options: { N: number; r: number; p: number }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** scrypt cost factor (N). Must be a power of 2. */
const SCRYPT_N = 16384;

/** scrypt block size (r). */
const SCRYPT_R = 8;

/** scrypt parallelisation factor (p). */
const SCRYPT_P = 1;

/** Derived key length in bytes (64 bytes = 512 bits). */
const KEY_LEN = 64;

/** Random salt length in bytes (32 bytes = 256 bits). */
const SALT_LEN = 32;

/** Minimum accepted password length. */
export const PASSWORD_MIN_LENGTH = 8;

/** Maximum accepted password length (bcrypt-compatible ceiling). */
export const PASSWORD_MAX_LENGTH = 72;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Validate that a plaintext password meets minimum complexity requirements.
 * Throws an Error (status 400) if the password is invalid.
 *
 * @param password - Plaintext password supplied by the user
 */
export function validatePasswordStrength(password: unknown): void {
  if (typeof password !== "string") {
    throw Object.assign(new Error("Password must be a string."), {
      status: 400,
    });
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    throw Object.assign(
      new Error(
        `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`
      ),
      { status: 400 }
    );
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    throw Object.assign(
      new Error(
        `Password must not exceed ${PASSWORD_MAX_LENGTH} characters.`
      ),
      { status: 400 }
    );
  }
}

// ---------------------------------------------------------------------------
// Core operations
// ---------------------------------------------------------------------------

/**
 * Hash a plaintext password with scrypt.
 *
 * @param password - Plaintext password (validated before hashing)
 * @returns Serialised hash string: "<N>$<r>$<p>$<saltHex>$<keyHex>"
 */
export async function hashPassword(password: string): Promise<string> {
  validatePasswordStrength(password);

  const salt = randomBytes(SALT_LEN);
  const derivedKey = await scryptAsync(password, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });

  return [
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("hex"),
    derivedKey.toString("hex"),
  ].join("$");
}

/**
 * Verify a plaintext password against a stored scrypt hash.
 *
 * @param password  - Plaintext password to check
 * @param storedHash - Hash string previously produced by {@link hashPassword}
 * @returns true if the password matches, false otherwise
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  // Reject obviously malformed passwords early (without revealing the hash format)
  if (typeof password !== "string" || password.length === 0) {
    return false;
  }

  const parts = storedHash.split("$");
  if (parts.length !== 5) {
    throw new Error("Invalid stored hash format.");
  }

  const [nStr, rStr, pStr, saltHex, keyHex] = parts as [
    string,
    string,
    string,
    string,
    string,
  ];

  const N = parseInt(nStr, 10);
  const r = parseInt(rStr, 10);
  const p = parseInt(pStr, 10);

  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) {
    throw new Error("Invalid scrypt parameters in stored hash.");
  }

  const salt = Buffer.from(saltHex, "hex");
  const storedKey = Buffer.from(keyHex, "hex");
  const keyLen = storedKey.length;

  const candidateKey = await scryptAsync(password, salt, keyLen, { N, r, p });

  // Constant-time comparison to prevent timing attacks
  if (candidateKey.length !== storedKey.length) {
    return false;
  }
  return timingSafeEqual(candidateKey, storedKey);
}
