/**
 * routes/certificates.ts
 *
 * Certificate API routes.
 *
 * Middleware order (SECURITY-CRITICAL):
 *   authenticate → requireRole → handleUpload → controller
 *
 * authenticate and requireRole MUST run before Multer so that
 * unauthenticated or unauthorized requests are rejected before
 * any file data is parsed into server memory.
 *
 * Route protection matrix:
 *   POST /                — ADMIN, ISSUER
 *   POST /verify          — ADMIN, ISSUER, VERIFIER
 *   POST /:id/revoke      — ADMIN, ISSUER (ISSUER: own certificates only)
 *   GET  /                — ADMIN, ISSUER, VERIFIER
 *   GET  /:id             — ADMIN, ISSUER, VERIFIER
 *
 * Public routes (/api/health, /api/auth/login) are NOT in this file
 * and remain unprotected.
 */

import { Router, Request, Response, NextFunction } from "express";
import { certificateUpload, MAX_FILE_SIZE_BYTES } from "../middleware/upload.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireRole } from "../middleware/requireRole.js";
import {
  postCertificate,
  postDatabaseCertificate,
  verifyCertificate,
  verifyDatabaseCertificateHandler,
  getCertificate,
  listCertificatesHandler,
  revokeCertificateHandler,
  revokeDatabaseCertificateHandler,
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
 * Approach 2: Conventional Database Routes
 *
 * POST /api/certificates/database/verify
 * POST /api/certificates/database
 * POST /api/certificates/database/:id/revoke
 *
 * NOTE: Declared before GET /:id so Express does not capture 'database' as an :id parameter.
 */
router.post(
  "/database/verify",
  authenticate,
  requireRole("ADMIN", "ISSUER", "VERIFIER"),
  handleUpload,
  verifyDatabaseCertificateHandler
);

router.post(
  "/database",
  authenticate,
  requireRole("ADMIN", "ISSUER"),
  handleUpload,
  postDatabaseCertificate
);

router.post(
  "/database/:id/revoke",
  authenticate,
  requireRole("ADMIN", "ISSUER"),
  revokeDatabaseCertificateHandler
);

/**
 * POST /api/certificates/verify
 *
 * Verify a certificate (defaults to blockchain; or conventional database if verificationMethod='DATABASE').
 * Accepts multipart/form-data with:
 *   - certificateId  (text)
 *   - certificate    (file: PDF, PNG, JPEG, or WebP; max 10 MB)
 *   - verificationMethod (optional: 'BLOCKCHAIN' | 'DATABASE')
 *
 * Authentication: Required (ADMIN, ISSUER, VERIFIER)
 * SECURITY: authenticate and requireRole run BEFORE Multer.
 */
router.post(
  "/verify",
  authenticate,
  requireRole("ADMIN", "ISSUER", "VERIFIER"),
  handleUpload,
  verifyCertificate
);

/**
 * POST /api/certificates
 *
 * Register a new certificate (defaults to blockchain; or conventional database if verificationMethod='DATABASE').
 * Accepts multipart/form-data with:
 *   - certificateId  (text)
 *   - certificate    (file: PDF, PNG, JPEG, or WebP; max 10 MB)
 *   - verificationMethod (optional: 'BLOCKCHAIN' | 'DATABASE')
 *
 * Authentication: Required (ADMIN, ISSUER only)
 * SECURITY: authenticate and requireRole run BEFORE Multer.
 */
router.post(
  "/",
  authenticate,
  requireRole("ADMIN", "ISSUER"),
  handleUpload,
  postCertificate
);

/**
 * GET /api/certificates
 *
 * List registered certificates from local database.
 * Supports filtering by ?method=DATABASE or ?method=BLOCKCHAIN.
 *
 * Authentication: Required (ADMIN, ISSUER, VERIFIER)
 */
router.get(
  "/",
  authenticate,
  requireRole("ADMIN", "ISSUER", "VERIFIER"),
  listCertificatesHandler
);

/**
 * POST /api/certificates/:id/revoke
 *
 * Revoke a registered certificate on the blockchain.
 *
 * Authentication: Required (ADMIN or ISSUER only)
 * ADMIN: may revoke any certificate.
 * ISSUER: may only revoke their own certificates (ownership enforced in service).
 *
 * No file upload — certificateId comes from the URL path parameter.
 * No Multer middleware required.
 *
 * SECURITY:
 *   - authenticate runs first (JWT verification)
 *   - requireRole("ADMIN", "ISSUER") rejects VERIFIER with 403
 *   - The service enforces ISSUER ownership via req.user.sub
 *
 * NOTE: This route MUST be declared before GET /:id to avoid Express
 * matching /:id before /:id/revoke on a POST request.
 */
router.post(
  "/:id/revoke",
  authenticate,
  requireRole("ADMIN", "ISSUER"),
  revokeCertificateHandler
);

/**
 * GET /api/certificates/:id
 *
 * Retrieve certificate metadata and blockchain status by certificate ID.
 *
 * Authentication: Required (ADMIN, ISSUER, VERIFIER)
 */
router.get(
  "/:id",
  authenticate,
  requireRole("ADMIN", "ISSUER", "VERIFIER"),
  getCertificate
);

export default router;
