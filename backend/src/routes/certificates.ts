/**
 * routes/certificates.ts
 *
 * Certificate API routes.
 *
 * Stage C: POST /api/certificates (registration)
 * Stage D+: GET, POST /api/certificates/:id/verify, etc.
 *
 * Multer middleware runs before the controller so that:
 * 1. File size / type violations are caught before any business logic runs.
 * 2. The controller receives a populated req.file buffer.
 *
 * Multer errors (LIMIT_FILE_SIZE, LIMIT_UNEXPECTED_FILE, fileFilter rejects)
 * are passed to the central error handler via a thin wrapper so they
 * receive proper 400 status codes rather than 500.
 */

import { Router, Request, Response, NextFunction } from "express";
import { certificateUpload, MAX_FILE_SIZE_BYTES } from "../middleware/upload.js";
import {
  postCertificate,
  verifyCertificate,
  getCertificate,
  listCertificatesHandler,
} from "../controllers/certificateController.js";

const router = Router();

/**
 * Wrap Multer to convert its custom MulterError objects into
 * standard Express errors compatible with the central errorHandler.
 */
function handleUpload(req: Request, res: Response, next: NextFunction): void {
  certificateUpload.single("certificate")(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    // Multer-specific errors
    if (
      err &&
      typeof err === "object" &&
      (err as Record<string, unknown>)["code"] !== undefined
    ) {
      const multerErr = err as { code: string; message: string };

      if (multerErr.code === "LIMIT_FILE_SIZE") {
        next(
          Object.assign(
            new Error(
              `File too large. Maximum allowed size is ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`
            ),
            { status: 400 }
          )
        );
        return;
      }

      if (multerErr.code === "LIMIT_UNEXPECTED_FILE") {
        next(
          Object.assign(
            new Error(
              "Unexpected file field. Use field name 'certificate' for the certificate file."
            ),
            { status: 400 }
          )
        );
        return;
      }
    }

    // File filter rejection or other errors — propagate as-is
    // (fileFilter already sets status: 400 on the error object)
    next(err);
  });
}

/**
 * POST /api/certificates/verify (Stage D)
 *
 * Verify a certificate against the blockchain.
 * Accepts multipart/form-data with:
 *   - certificateId  (text)
 *   - certificate    (file: PDF, PNG, JPEG, or WebP; max 10 MB)
 */
router.post("/verify", handleUpload, verifyCertificate);

/**
 * POST /api/certificates (Stage C)
 *
 * Register a new certificate.
 * Accepts multipart/form-data with:
 *   - certificateId  (text)
 *   - certificate    (file: PDF, PNG, JPEG, or WebP; max 10 MB)
 */
router.post("/", handleUpload, postCertificate);

/**
 * GET /api/certificates (Stage D)
 *
 * List registered certificates from local database.
 */
router.get("/", listCertificatesHandler);

/**
 * GET /api/certificates/:id (Stage D)
 *
 * Retrieve certificate metadata and blockchain status by certificate ID.
 */
router.get("/:id", getCertificate);

export default router;

