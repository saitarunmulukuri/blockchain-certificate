/**
 * hashingService.ts
 *
 * SHA-256 hashing service for certificate files.
 *
 * Uses ONLY Node.js built-in crypto — no external packages.
 *
 * The digest is returned as a hex string prefixed with "0x" so it is
 * ready to be passed directly to ethers.js as a bytes32 value:
 *
 *   ethers.hexlify("0x" + hash)   — already in hex, no conversion needed
 *
 * Solidity bytes32 expects exactly 32 bytes (64 hex chars + "0x" prefix).
 * SHA-256 always produces a 32-byte digest, so the output is always valid.
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

/**
 * Result returned by every hashing operation.
 */
export interface HashResult {
  /** SHA-256 hex digest prefixed with "0x" — ready for ethers.js bytes32 */
  hex: string;
  /** SHA-256 hex digest without prefix — for storage/display */
  hexRaw: string;
  /** Byte length of the input data that was hashed */
  byteLength: number;
}

/**
 * Compute the SHA-256 hash of a Buffer or Uint8Array.
 *
 * @param data - Raw bytes to hash
 * @returns HashResult containing the digest in multiple representations
 */
export function hashBuffer(data: Buffer | Uint8Array): HashResult {
  const hexRaw = createHash("sha256").update(data).digest("hex");
  return {
    hex: "0x" + hexRaw,
    hexRaw,
    byteLength: data.length,
  };
}

/**
 * Compute the SHA-256 hash of a file at the given absolute path.
 *
 * Reads the entire file into memory.  Suitable for certificate PDFs
 * which are expected to be at most a few MB.
 *
 * @param filePath - Absolute path to the file
 * @returns Promise resolving to HashResult
 * @throws If the file cannot be read
 */
export async function hashFile(filePath: string): Promise<HashResult> {
  const data = await readFile(filePath);
  return hashBuffer(data);
}

/**
 * Compute the SHA-256 hash of a UTF-8 string.
 * Primarily used in tests.
 *
 * @param text - Input string
 * @returns HashResult
 */
export function hashString(text: string): HashResult {
  return hashBuffer(Buffer.from(text, "utf8"));
}
