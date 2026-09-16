/**
 * upload.ts
 *
 * Multer configuration for certificate file uploads.
 *
 * Design decisions:
 * ─────────────────────────────────────────────────────────────────────
 * - memoryStorage is used: the file buffer is passed to the storage
 *   service which saves it under a UUID filename.  This avoids Multer
 *   writing to a temp path under the original (untrusted) name.
 * - File size is limited to 10 MB (reasonable for certificate PDFs).
 * - MIME type filter allows only PDF, PNG, JPEG, and WebP.
 *   Executable, script, and HTML uploads are rejected.
 * - The file field name is 'certificate' — must match the frontend form.
 * ─────────────────────────────────────────────────────────────────────
 */

import multer from "multer";
import { Request } from "express";

/** Maximum allowed certificate file size in bytes (10 MB) */
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

/** Allowed MIME types for certificate uploads */
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

/**
 * Multer file filter — rejects unsupported MIME types immediately.
 * Returns a 400-level error through Multer's callback mechanism.
 */
const fileFilter: multer.Options["fileFilter"] = (
  _req: Request,
  file,
  cb
) => {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      Object.assign(
        new Error(
          `Unsupported file type '${file.mimetype}'. ` +
            "Allowed types: PDF, PNG, JPEG, WebP."
        ),
        { status: 400 }
      )
    );
  }
};

/**
 * Multer instance configured for certificate uploads.
 *
 * Uses memoryStorage — the buffer is available on req.file.buffer.
 * The actual disk write is done by storeCertificateFile() in the service.
 */
export const certificateUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1, // exactly one file per request
  },
  fileFilter,
});
