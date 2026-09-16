/**
 * certificateController.ts
 *
 * Thin HTTP adapter for certificate operations.
 *
 * Responsibilities:
 *  - Extract and validate HTTP-level inputs (req.body, req.file)
 *  - Call the appropriate service function
 *  - Map service results to HTTP responses
 *  - Map service errors to appropriate HTTP status codes
 *
 * No business logic lives here — all logic is in certificateService.ts.
 */

import { Request, Response, NextFunction } from "express";
import {
  registerCertificate,
  verifyCertificateDocument,
  getCertificateDetails,
  listCertificates,
  revokeCertificate,
} from "../services/certificateService.js";

// ---------------------------------------------------------------------------
// POST /api/certificates
// ---------------------------------------------------------------------------

/**
 * Handle POST /api/certificates
 *
 * Expects multipart/form-data with:
 *   - certificateId (text field)
 *   - certificate   (file field, required)
 *
 * Responds:
 *   201 Created   — successful registration
 *   400 Bad Request — missing/invalid input or unsupported file type
 *   409 Conflict  — certificate ID already registered
 *   500 Internal Server Error — blockchain or database failure
 */
export async function postCertificate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // --- File presence check ---
    // Multer populates req.file only when a file field named 'certificate' is present.
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: {
          message: "A certificate file is required (field name: 'certificate').",
          status: 400,
        },
      });
      return;
    }

    const { certificateId } = req.body as { certificateId?: string };

    // Extract the authenticated issuer ID from the verified JWT.
    // req.user is guaranteed to be present at this point because authenticate
    // and requireRole("ADMIN", "ISSUER") run before this handler.
    // The client CANNOT override this value via body, form field, or query parameter.
    const issuerUserId = req.user!.sub;

    // Call the service — it handles all business logic and throws AppErrors
    const result = await registerCertificate({
      certificateId: certificateId ?? "",
      fileBuffer: req.file.buffer,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      issuerUserId,
    });

    res.status(201).json({
      success: true,
      message: "Certificate registered successfully.",
      data: {
        certificateId: result.certificateId,
        sha256Hex: result.sha256Hex,
        txHash: result.txHash,
        blockNumber: result.blockNumber,
        issuerAddress: result.issuerAddress,
        issuerUserId: result.issuerUserId,
        registeredAt: result.registeredAt,
        file: {
          originalFilename: result.originalFilename,
          storedFilename: result.storedFilename,
          mimeType: result.mimeType,
          fileSizeBytes: result.fileSizeBytes,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /api/certificates/verify (Stage D)
// ---------------------------------------------------------------------------

/**
 * Handle POST /api/certificates/verify
 *
 * Expects multipart/form-data with:
 *   - certificateId (text field)
 *   - certificate   (file field, required)
 *
 * Responds:
 *   200 OK — verification executed against blockchain
 *   400 Bad Request — missing/invalid certificateId or missing/invalid file
 *   500 Internal Server Error — blockchain RPC failure or unexpected error
 */
export async function verifyCertificate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: {
          message: "A certificate file is required (field name: 'certificate').",
          status: 400,
        },
      });
      return;
    }

    const { certificateId } = req.body as { certificateId?: string };

    // Extract the authenticated user ID from the verified JWT for audit logging.
    // req.user is guaranteed to be present because authenticate + requireRole ran first.
    // The client CANNOT override this value via body, form field, or query parameter.
    const requestedByUserId = req.user!.sub;

    const result = await verifyCertificateDocument({
      certificateId: certificateId ?? "",
      fileBuffer: req.file.buffer,
      requestedByUserId,
      requestIp: req.ip ?? req.socket.remoteAddress ?? null,
    });


    res.status(200).json({
      success: true,
      message: "Certificate verification completed.",
      data: {
        certificateId: result.certificateId,
        status: result.status,
        hashMatches: result.hashMatches,
        revoked: result.revoked,
        exists: result.exists,
        submittedHash: result.submittedHash,
        ...(result.issuerAddress ? { issuerAddress: result.issuerAddress } : {}),
        ...(result.registeredAt ? { registeredAt: result.registeredAt } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /api/certificates/:id (Stage D)
// ---------------------------------------------------------------------------

/**
 * Handle GET /api/certificates/:id
 *
 * Retrieves local metadata and blockchain-authoritative state.
 *
 * Responds:
 *   200 OK — certificate details
 *   400 Bad Request — invalid certificate ID format
 *   404 Not Found — certificate not found locally or on-chain
 *   500 Internal Server Error — blockchain RPC failure or unexpected error
 */
export async function getCertificate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const result = await getCertificateDetails(id);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /api/certificates (Stage D)
// ---------------------------------------------------------------------------

/**
 * Handle GET /api/certificates
 *
 * Lists registered certificates from local database.
 *
 * Responds:
 *   200 OK — list of certificates and total count
 */
export async function listCertificatesHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const offset = req.query.offset ? Number(req.query.offset) : 0;
    const result = listCertificates(limit, offset);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /api/certificates/:id/revoke (Phase 4)
// ---------------------------------------------------------------------------

/**
 * Handle POST /api/certificates/:id/revoke
 *
 * Revokes an existing certificate by calling the smart contract's
 * revokeCertificate() function (onlyOwner).
 *
 * Authorization (enforced by middleware AND service layer):
 *   ADMIN — may revoke any certificate
 *   ISSUER — may only revoke certificates they originally issued
 *   VERIFIER — rejected with 403 (by requireRole middleware)
 *
 * Security:
 *   - certificateId comes from req.params.id (URL path) — validated by the service.
 *   - requestedByUserId comes from req.user.sub (verified JWT) — never from the body.
 *   - requestedByRole comes from req.user.role (verified JWT) — never from the body.
 *
 * Responds:
 *   200 OK          — successful revocation with txHash, blockNumber, revokedAt
 *   400 Bad Request — invalid certificate ID format
 *   403 Forbidden   — ISSUER attempting to revoke another issuer's certificate
 *   404 Not Found   — certificate does not exist
 *   409 Conflict    — certificate is already revoked
 *   500 Internal    — blockchain or database failure
 */
export async function revokeCertificateHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // req.user is guaranteed by authenticate + requireRole("ADMIN", "ISSUER")
    const requestedByUserId = req.user!.sub;
    const requestedByRole = req.user!.role as "ADMIN" | "ISSUER";

    // Certificate ID comes from the URL path parameter, not the request body.
    const { id: certificateId } = req.params;

    const result = await revokeCertificate({
      certificateId: certificateId ?? "",
      requestedByUserId,
      requestedByRole,
    });

    res.status(200).json({
      success: true,
      message: "Certificate revoked successfully.",
      data: {
        certificateId: result.certificateId,
        txHash: result.txHash,
        blockNumber: result.blockNumber,
        revokedAt: result.revokedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}
