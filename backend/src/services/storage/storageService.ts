/**
 * storageService.ts
 *
 * Certificate file storage service.
 *
 * Handles safe, collision-resistant storage of uploaded certificate files.
 *
 * Design decisions:
 *  - Stored filenames are UUIDs with the original extension preserved.
 *    This prevents collisions and removes any path traversal risk from
 *    user-supplied filenames.
 *  - The original filename is captured as metadata so the file can be
 *    presented to the user with its original name later.
 *  - The upload directory is created on first use if it does not exist.
 *  - Stored paths are fully resolved and validated to remain inside the
 *    configured upload directory (defence against path traversal).
 */

import { randomUUID } from "node:crypto";
import { mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIRECTORY } from "../../config/env.js";

/**
 * Metadata returned after successfully storing a certificate file.
 */
export interface StoredFile {
  /** UUID-based filename used on disk (with original extension) */
  storedFilename: string;
  /** Absolute path to the stored file */
  storedPath: string;
  /** Original filename supplied by the uploader — kept as metadata only */
  originalFilename: string;
  /** MIME type inferred from multer (or 'application/octet-stream') */
  mimeType: string;
  /** File size in bytes */
  sizeBytes: number;
}

/**
 * Ensure the upload directory exists.
 * Called once at startup and before each store operation for safety.
 */
export async function ensureUploadDirectory(): Promise<void> {
  await mkdir(UPLOAD_DIRECTORY, { recursive: true });
}

/**
 * Derive a safe file extension from an original filename.
 * Returns an empty string if no extension is found.
 * Allows only alphanumeric extensions up to 10 characters.
 */
function safeExtension(originalFilename: string): string {
  const ext = path.extname(originalFilename).toLowerCase();
  // Allow only alphanumeric extensions, max 10 chars (e.g. .pdf, .png, .jpg)
  if (/^\.[a-z0-9]{1,10}$/.test(ext)) {
    return ext;
  }
  return "";
}

/**
 * Store a certificate file buffer to the upload directory.
 *
 * @param fileBuffer   - Raw file bytes (from Multer memoryStorage or readFile)
 * @param originalName - Original filename from the client
 * @param mimeType     - MIME type string
 * @returns Promise resolving to StoredFile metadata
 * @throws If the stored path escapes the upload directory
 */
export async function storeCertificateFile(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string
): Promise<StoredFile> {
  await ensureUploadDirectory();

  const ext = safeExtension(originalName);
  const storedFilename = randomUUID() + ext;

  // Resolve and validate the final path stays inside UPLOAD_DIRECTORY
  const storedPath = path.resolve(UPLOAD_DIRECTORY, storedFilename);
  if (!storedPath.startsWith(path.resolve(UPLOAD_DIRECTORY) + path.sep)) {
    throw new Error(
      `Path traversal detected: resolved path escapes upload directory`
    );
  }

  await writeFile(storedPath, fileBuffer);

  const fileStat = await stat(storedPath);

  return {
    storedFilename,
    storedPath,
    originalFilename: path.basename(originalName),
    mimeType: mimeType || "application/octet-stream",
    sizeBytes: fileStat.size,
  };
}

/**
 * Check whether the upload directory currently exists and is accessible.
 * Useful for health/diagnostic checks.
 */
export async function isUploadDirectoryReady(): Promise<boolean> {
  try {
    const s = await stat(UPLOAD_DIRECTORY);
    return s.isDirectory();
  } catch {
    return false;
  }
}
