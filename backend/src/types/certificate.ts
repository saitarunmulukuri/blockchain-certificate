/**
 * certificate.ts
 *
 * Domain types for certificates in the application.
 *
 * Separation of concerns:
 * ─────────────────────────────────────────────────────────────────────
 * issuerUserId  — Application user ID (users.id) of the ISSUER account
 *                 who registered the certificate. NULL for legacy certificates.
 *
 * issuerAddress — Ethereum wallet address of the contract custodian that
 *                 submitted the blockchain transaction.
 * ─────────────────────────────────────────────────────────────────────
 */

/** The four distinct verification states */
export type VerificationStatus =
  | "VALID"
  | "TAMPERED"
  | "REVOKED"
  | "NOT_FOUND";

/**
 * Full certificate record as stored in the SQLite certificates table.
 */
export interface CertificateRecord {
  id: number;
  certificateId: string;
  originalFilename: string;
  storedFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hex: string;
  issuerAddress: string;
  issuerUserId: number | null;
  txHash: string;
  blockNumber: number;
  isRevoked: boolean;
  registeredAt: string; // ISO-8601
  createdAt: string;    // ISO-8601
  updatedAt: string;    // ISO-8601
}

/** Input to the certificate registration workflow */
export interface RegisterCertificateInput {
  certificateId: string;
  fileBuffer: Buffer;
  originalFilename: string;
  mimeType: string;
  /** Application user ID of the registering ISSUER (optional) */
  issuerUserId?: number | null;
}

/** Successful registration result returned to the caller */
export interface RegisterCertificateResult {
  certificateId: string;
  sha256Hex: string;
  txHash: string;
  blockNumber: number;
  issuerAddress: string;
  issuerUserId: number | null;
  registeredAt: string; // ISO-8601
  originalFilename: string;
  storedFilename: string;
  mimeType: string;
  fileSizeBytes: number;
}

/** Input to the certificate verification workflow */
export interface VerifyCertificateInput {
  certificateId: string;
  fileBuffer: Buffer;
  /** Application user ID requesting verification, if authenticated */
  requestedByUserId?: number | null;
  /** Client IP address for audit logging */
  requestIp?: string | null;
}

/** Verification result model */
export interface VerifyCertificateResult {
  certificateId: string;
  status: VerificationStatus;
  exists: boolean;
  hashMatches: boolean;
  revoked: boolean;
  submittedHash: string;
  issuerAddress?: string;
  registeredAt?: string; // ISO-8601
}

/** Query inspection details model */
export interface CertificateDetailsResult {
  certificateId: string;
  blockchain: {
    exists: boolean;
    revoked: boolean;
    issuerAddress?: string;
    registeredAt?: string;
  };
  local: {
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    sha256Hex: string;
    txHash: string;
    blockNumber: number;
    issuerUserId: number | null;
    registeredAt: string;
    createdAt: string;
  } | null;
}

/** Summary for certificate listing */
export interface CertificateSummary {
  certificateId: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hex: string;
  issuerAddress: string;
  issuerUserId: number | null;
  txHash: string;
  blockNumber: number;
  isRevoked: boolean;
  registeredAt: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Revocation (Phase 4)
// ---------------------------------------------------------------------------

/** Input to the certificate revocation workflow */
export interface RevokeCertificateInput {
  /** The certificate ID to revoke (from req.params.id) */
  certificateId: string;
  /**
   * Application user ID of the requester (from req.user.sub).
   * MUST come from the verified JWT — never from client body/query.
   * Used for ISSUER ownership enforcement.
   */
  requestedByUserId: number;
  /**
   * The role of the requesting user (from req.user.role).
   * Used to determine if ownership check is required.
   * ADMIN: skip ownership check.
   * ISSUER: must own the certificate (issuer_user_id === requestedByUserId).
   */
  requestedByRole: "ADMIN" | "ISSUER";
}

/** Result returned by a successful revocation */
export interface RevokeCertificateResult {
  certificateId: string;
  txHash: string;
  blockNumber: number;
  revokedAt: string; // ISO-8601
}
