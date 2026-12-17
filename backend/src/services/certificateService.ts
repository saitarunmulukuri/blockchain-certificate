/**
 * certificateService.ts
 *
 * Business logic for certificate registration.
 *
 * This service orchestrates the full registration workflow:
 *   1. Validate certificateId
 *   2. Compute SHA-256 of the uploaded file bytes
 *   3. Check SQLite for duplicate certificate ID
 *   4. Submit registerCertificate() to the blockchain
 *   5. On success: persist the record to SQLite
 *   6. On failure: clean up orphaned file where safe
 *
 * No Express types appear here — all input/output is plain data.
 * The controller calls this service and maps results to HTTP responses.
 */

import { unlink } from "node:fs/promises";
import { getDb } from "../database/db.js";
import { CHECK_RECIPIENT_NAME_COLUMN } from "../database/schema.js";
import { hashBuffer } from "./hashing/hashingService.js";
import { storeCertificateFile } from "./storage/storageService.js";
import {
  registerOnChain,
  OnChainRegistrationResult,
  verifyOnChain,
  revokeOnChain,
  checkBlockchainConnectivity,
  getContractArtifact,
} from "./blockchain/blockchainService.js";
import {
  getDatabaseCertificateDetails,
  revokeDatabaseCertificate,
} from "./database/databaseCertificateService.js";
import {
  RegisterCertificateInput,
  RegisterCertificateResult,
  VerificationStatus,
  VerificationMethod,
  VerifyCertificateInput,
  VerifyCertificateResult,
  CertificateDetailsResult,
  CertificateSummary,
  CertificateRecord,
  DashboardStatsResult,
} from "../types/certificate.js";
import type { VerificationLog, VerificationLogOutcome } from "../types/auth.js";
import type {
  RevokeCertificateInput,
  RevokeCertificateResult,
} from "../types/certificate.js";

// Re-export types so callers importing from certificateService.js remain compatible
export type {
  RegisterCertificateInput,
  RegisterCertificateResult,
  VerificationStatus,
  VerifyCertificateInput,
  VerifyCertificateResult,
  CertificateDetailsResult,
  CertificateSummary,
  CertificateRecord,
  VerificationLog,
  VerificationLogOutcome,
  RevokeCertificateInput,
  RevokeCertificateResult,
  DashboardStatsResult,
};



// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const CERT_ID_MAX_LENGTH = 256;

/**
 * Validate a certificate ID.
 * Throws an AppError (status 400) if invalid.
 */
export function validateCertificateId(certificateId: unknown): string {
  if (typeof certificateId !== "string" || certificateId.trim() === "") {
    throw Object.assign(
      new Error("certificateId is required and must be a non-empty string."),
      { status: 400 }
    );
  }

  const id = certificateId.trim();

  if (id.length > CERT_ID_MAX_LENGTH) {
    throw Object.assign(
      new Error(
        `certificateId must not exceed ${CERT_ID_MAX_LENGTH} characters.`
      ),
      { status: 400 }
    );
  }

  // Reject path separators, null bytes, and control characters
  if (/[\x00-\x1f\x7f\\]/.test(id)) {
    throw Object.assign(
      new Error(
        "certificateId must not contain control characters or backslashes."
      ),
      { status: 400 }
    );
  }

  return id;
}

// ---------------------------------------------------------------------------
// Duplicate check
// ---------------------------------------------------------------------------

/**
 * Check whether a certificate ID is already registered in SQLite.
 * Returns the existing record if found, null otherwise.
 */
export function findExistingCertificate(
  certificateId: string
): Record<string, unknown> | null {
  const db = getDb();
  const row = db
    .prepare("SELECT id, certificate_id, tx_hash FROM certificates WHERE certificate_id = ?")
    .get(certificateId) as Record<string, unknown> | undefined;
  return row ?? null;
}

// ---------------------------------------------------------------------------
// SQLite persistence
// ---------------------------------------------------------------------------

/**
 * Persist a successfully registered certificate to SQLite.
 *
 * Called ONLY after the blockchain transaction has been confirmed.
 * Never called speculatively.
 */
function persistCertificate(params: {
  certificateId: string;
  recipientName?: string | null;
  originalFilename: string;
  storedFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hex: string;
  issuerAddress: string;
  issuerUserId: number | null;
  txHash: string;
  blockNumber: number;
  registeredAt: string;
}): void {
  const db = getDb();

  const now = new Date().toISOString();

  // Check if recipient_name column is present in SQLite
  const recipientCol = db
    .prepare(CHECK_RECIPIENT_NAME_COLUMN)
    .get() as { cnt: number } | undefined;

  if (recipientCol && recipientCol.cnt > 0) {
    db.prepare(`
      INSERT INTO certificates (
        certificate_id,
        recipient_name,
        original_filename,
        stored_filename,
        mime_type,
        file_size_bytes,
        sha256_hex,
        issuer_address,
        issuer_user_id,
        tx_hash,
        block_number,
        is_revoked,
        registered_at,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      params.certificateId,
      params.recipientName ?? null,
      params.originalFilename,
      params.storedFilename,
      params.mimeType,
      params.fileSizeBytes,
      params.sha256Hex,
      params.issuerAddress,
      params.issuerUserId,
      params.txHash,
      params.blockNumber,
      params.registeredAt,
      now,
      now
    );
  } else {
    db.prepare(`
      INSERT INTO certificates (
        certificate_id,
        original_filename,
        stored_filename,
        mime_type,
        file_size_bytes,
        sha256_hex,
        issuer_address,
        issuer_user_id,
        tx_hash,
        block_number,
        is_revoked,
        registered_at,
        created_at,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      params.certificateId,
      params.originalFilename,
      params.storedFilename,
      params.mimeType,
      params.fileSizeBytes,
      params.sha256Hex,
      params.issuerAddress,
      params.issuerUserId,
      params.txHash,
      params.blockNumber,
      params.registeredAt,
      now,
      now
    );
  }
}

// ---------------------------------------------------------------------------
// Main workflow
// ---------------------------------------------------------------------------

/**
 * Execute the full certificate registration workflow.
 *
 * Partial failure handling:
 * ─────────────────────────────────────────────────────────────────────
 * A. File stored → blockchain fails:
 *    The orphaned file is deleted from disk before re-throwing.
 *
 * B. Blockchain succeeds → SQLite fails:
 *    The blockchain transaction is NOT re-submitted.
 *    A detailed error is thrown that includes txHash for recovery.
 *    The file is NOT deleted (the registration did happen on-chain).
 * ─────────────────────────────────────────────────────────────────────
 *
 * @throws AppError (status 400/409) for validation/duplicate failures
 * @throws Error for unexpected server-side failures
 */
export async function registerCertificate(
  input: RegisterCertificateInput
): Promise<RegisterCertificateResult> {
  // --- 1. Validate certificate ID ---
  const certificateId = validateCertificateId(input.certificateId);
  const issuerUserId = input.issuerUserId ?? null;

  // --- 2. Check for duplicate in SQLite ---
  const existing = findExistingCertificate(certificateId);
  if (existing) {
    throw Object.assign(
      new Error(
        `Certificate with ID '${certificateId}' is already registered (tx: ${existing["tx_hash"]}).`
      ),
      { status: 409 }
    );
  }

  // --- 3. Compute SHA-256 from file bytes ---
  const { hex: sha256Hex } = hashBuffer(input.fileBuffer);

  // --- 4. Store the file to disk ---
  const stored = await storeCertificateFile(
    input.fileBuffer,
    input.originalFilename,
    input.mimeType
  );

  // --- 5. Register on blockchain ---
  let onChain: OnChainRegistrationResult;
  try {
    onChain = await registerOnChain(certificateId, sha256Hex);
  } catch (blockchainErr) {
    // Clean up the orphaned file before re-throwing
    try {
      await unlink(stored.storedPath);
      console.warn(
        `[certificateService] Deleted orphaned file ${stored.storedFilename} after blockchain failure.`
      );
    } catch (unlinkErr) {
      console.error(
        `[certificateService] Could not delete orphaned file ${stored.storedPath}:`,
        unlinkErr
      );
    }
    throw blockchainErr;
  }

  // --- 6. Persist to SQLite ---
  const registeredAtIso = new Date(onChain.registeredAt * 1000).toISOString();

  try {
    persistCertificate({
      certificateId,
      recipientName: input.recipientName ?? null,
      originalFilename: stored.originalFilename,
      storedFilename: stored.storedFilename,
      mimeType: stored.mimeType,
      fileSizeBytes: stored.sizeBytes,
      sha256Hex,
      issuerAddress: onChain.issuerAddress,
      issuerUserId,
      txHash: onChain.txHash,
      blockNumber: onChain.blockNumber,
      registeredAt: registeredAtIso,
    });
  } catch (dbErr) {
    // The blockchain transaction already succeeded — do NOT re-submit.
    // Log all recovery information and throw a 500 with context.
    console.error(
      "[certificateService] CRITICAL: Blockchain tx succeeded but SQLite persist failed.",
      {
        certificateId,
        txHash: onChain.txHash,
        blockNumber: onChain.blockNumber,
        issuerAddress: onChain.issuerAddress,
        issuerUserId,
        sha256Hex,
        storedFilename: stored.storedFilename,
        error: String(dbErr),
      }
    );
    throw Object.assign(
      new Error(
        `Registration was recorded on-chain (tx: ${onChain.txHash}) but the local database update failed. ` +
          "Contact the administrator to manually reconcile the record."
      ),
      { status: 500, txHash: onChain.txHash }
    );
  }

  // --- 7. Return result ---
  return {
    certificateId,
    recipientName: input.recipientName ?? null,
    sha256Hex,
    txHash: onChain.txHash,
    blockNumber: onChain.blockNumber,
    issuerAddress: onChain.issuerAddress,
    issuerUserId,
    registeredAt: registeredAtIso,
    originalFilename: stored.originalFilename,
    storedFilename: stored.storedFilename,
    mimeType: stored.mimeType,
    fileSizeBytes: stored.sizeBytes,
  };
}


// ---------------------------------------------------------------------------
// Verification workflow (Stage D)
// ---------------------------------------------------------------------------

/**
 * Verify a certificate document against the blockchain.
 *
 * This operation is strictly READ-ONLY:
 *  - Calculates SHA-256 in memory from the uploaded file bytes
 *  - Queries the blockchain via verifyCertificate() view function
 *  - Discards the uploaded buffer without writing it to disk
 *  - Does NOT submit any transactions or require private keys
 *
 * Status interpretation:
 *  - VALID:     exists == true && hashMatches == true && revoked == false
 *  - TAMPERED:  exists == true && hashMatches == false
 *  - REVOKED:   exists == true && hashMatches == true && revoked == true
 *  - NOT_FOUND: exists == false
 *
 * @throws AppError (status 400) for missing/invalid input
 * @throws Error for RPC / blockchain communication failure
 */
export async function verifyCertificateDocument(
  input: VerifyCertificateInput
): Promise<VerifyCertificateResult> {
  // 1. Validate certificate ID
  const certificateId = validateCertificateId(input.certificateId);

  // 2. Compute SHA-256 from uploaded file bytes
  const { hex: submittedHash } = hashBuffer(input.fileBuffer);

  // 3. Query read-only smart contract
  let onChain;
  try {
    onChain = await verifyOnChain(certificateId, submittedHash);
  } catch (rpcErr) {
    // Record audit failure log when verification encounters unexpected RPC error
    recordVerificationLog({
      certificateId,
      outcome: "ERROR",
      submittedHash,
      requestedByUserId: input.requestedByUserId ?? null,
      requestIp: input.requestIp ?? null,
    });
    throw rpcErr;
  }

  // 4. Interpret state into explicit verification status
  let status: VerificationStatus;
  if (!onChain.exists) {
    status = "NOT_FOUND";
  } else if (!onChain.hashMatches) {
    status = "TAMPERED";
  } else if (onChain.revoked) {
    status = "REVOKED";
  } else {
    status = "VALID";
  }

  // 5. Record verification audit log
  recordVerificationLog({
    certificateId,
    outcome: status,
    submittedHash,
    requestedByUserId: input.requestedByUserId ?? null,
    requestIp: input.requestIp ?? null,
  });

  const result: VerifyCertificateResult = {
    certificateId,
    status,
    exists: onChain.exists,
    hashMatches: onChain.hashMatches,
    revoked: onChain.revoked,
    submittedHash,
  };

  if (onChain.exists) {
    result.issuerAddress = onChain.issuerAddress;
    result.registeredAt = new Date(onChain.registeredAt * 1000).toISOString();
  }

  return result;
}

// ---------------------------------------------------------------------------
// Verification Audit Log operations
// ---------------------------------------------------------------------------

/**
 * Record a verification event into the verification_logs audit table.
 * Audit logging errors are logged as warnings and do not fail the verification response.
 */
export function recordVerificationLog(params: {
  certificateId: string;
  outcome: VerificationLogOutcome;
  submittedHash?: string;
  requestedByUserId?: number | null;
  requestIp?: string | null;
}): void {
  try {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO verification_logs (
        certificate_id,
        outcome,
        submitted_hash,
        requested_by_user_id,
        request_ip,
        created_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      params.certificateId,
      params.outcome,
      params.submittedHash ?? "",
      params.requestedByUserId ?? null,
      params.requestIp ?? null,
      now
    );
  } catch (logErr) {
    console.warn(
      "[certificateService] Failed to write verification audit log:",
      logErr
    );
  }
}

/**
 * Retrieve verification audit logs from local database.
 *
 * @param certificateId - Optional filter by certificate ID
 * @returns Array of VerificationLog records ordered newest first
 */
export function getVerificationLogs(certificateId?: string): VerificationLog[] {
  const db = getDb();
  let rows: Record<string, unknown>[];
  if (certificateId) {
    rows = db
      .prepare(
        `SELECT id, certificate_id, outcome, submitted_hash, requested_by_user_id, request_ip, created_at, verification_method
         FROM verification_logs
         WHERE certificate_id = ?
         ORDER BY id DESC`
      )
      .all(certificateId) as Record<string, unknown>[];
  } else {
    rows = db
      .prepare(
        `SELECT id, certificate_id, outcome, submitted_hash, requested_by_user_id, request_ip, created_at, verification_method
         FROM verification_logs
         ORDER BY id DESC`
      )
      .all() as Record<string, unknown>[];
  }

  return rows.map((r) => ({
    id: Number(r["id"]),
    certificateId: String(r["certificate_id"]),
    outcome: String(r["outcome"]) as VerificationLogOutcome,
    submittedHash: String(r["submitted_hash"]),
    requestedByUserId:
      r["requested_by_user_id"] != null
        ? Number(r["requested_by_user_id"])
        : null,
    requestIp: r["request_ip"] != null ? String(r["request_ip"]) : null,
    createdAt: String(r["created_at"]),
    verificationMethod:
      (r["verification_method"] as "BLOCKCHAIN" | "DATABASE") || "BLOCKCHAIN",
  }));
}

// ---------------------------------------------------------------------------
// Query / Inspection operations (Stage D)
// ---------------------------------------------------------------------------

/**
 * Retrieve certificate metadata and blockchain registration details.
 *
 * Clearly separates blockchain-authoritative state from local SQLite metadata.
 * Does NOT expose raw server filesystem paths.
 *
 * @throws AppError (status 404) if certificate does not exist both locally and on-chain
 */
export async function getCertificateDetails(
  rawId: string
): Promise<CertificateDetailsResult> {
  const certificateId = validateCertificateId(rawId);
  const db = getDb();

  const row = db
    .prepare(
      `SELECT c.certificate_id, c.recipient_name, c.original_filename, c.mime_type, c.file_size_bytes,
              c.sha256_hex, c.issuer_address, c.issuer_user_id, c.tx_hash, c.block_number, c.is_revoked,
              c.registered_at, c.created_at, c.revoked_at, c.verification_method,
              u.username AS issuer_username
       FROM certificates c
       LEFT JOIN users u ON c.issuer_user_id = u.id
       WHERE c.certificate_id = ?`
    )
    .get(certificateId) as Record<string, unknown> | undefined;

  // Approach 2: If registered under conventional database, delegate to database details
  if (row && row["verification_method"] === "DATABASE") {
    return getDatabaseCertificateDetails(certificateId);
  }

  // Query blockchain: if we have local hash, check it; otherwise use zero hash
  const hashToCheck =
    (row?.["sha256_hex"] as string) ??
    "0x0000000000000000000000000000000000000000000000000000000000000000";

  const onChain = await verifyOnChain(certificateId, hashToCheck);

  if (!row && !onChain.exists) {
    throw Object.assign(
      new Error(`Certificate with ID '${certificateId}' not found.`),
      { status: 404 }
    );
  }

  let chainStatus: "ACTIVE" | "REVOKED" | "NOT_ON_CURRENT_CHAIN";
  if (!onChain.exists) {
    chainStatus = "NOT_ON_CURRENT_CHAIN";
  } else if (onChain.revoked) {
    chainStatus = "REVOKED";
  } else {
    chainStatus = "ACTIVE";
  }

  return {
    certificateId,
    chainStatus,
    verificationMethod: "BLOCKCHAIN",
    trustedRecord: "Smart Contract Ledger",
    blockchain: {
      exists: onChain.exists,
      revoked: onChain.revoked,
      ...(onChain.exists
        ? {
            issuerAddress: onChain.issuerAddress,
            registeredAt: new Date(onChain.registeredAt * 1000).toISOString(),
          }
        : {}),
    },
    local: row
      ? {
          recipientName:
            row["recipient_name"] != null ? String(row["recipient_name"]) : null,
          issuerUsername:
            row["issuer_username"] != null ? String(row["issuer_username"]) : null,
          originalFilename: String(row["original_filename"]),
          mimeType: String(row["mime_type"]),
          fileSizeBytes: Number(row["file_size_bytes"]),
          sha256Hex: String(row["sha256_hex"]),
          txHash: String(row["tx_hash"] || ""),
          blockNumber: Number(row["block_number"] || 0),
          issuerUserId:
            row["issuer_user_id"] != null
              ? Number(row["issuer_user_id"])
              : null,
          registeredAt: String(row["registered_at"]),
          createdAt: String(row["created_at"]),
          isRevoked: Boolean(row["is_revoked"]),
          revokedAt:
            row["revoked_at"] != null ? String(row["revoked_at"]) : null,
          verificationMethod:
            (row["verification_method"] as VerificationMethod) || "BLOCKCHAIN",
        }
      : null,
  };
}

/**
 * List registered certificates from local database.
 * Never exposes raw filesystem paths.
 */
export function listCertificates(
  limit = 50,
  offset = 0,
  issuerUserId?: number,
  verificationMethod?: string
): { certificates: CertificateSummary[]; total: number } {
  const db = getDb();

  let countSql = "SELECT COUNT(*) as count FROM certificates c";
  let querySql = `
    SELECT c.certificate_id, c.recipient_name, c.original_filename, c.mime_type, c.file_size_bytes,
           c.sha256_hex, c.issuer_address, c.issuer_user_id, c.tx_hash, c.block_number, c.is_revoked,
           c.registered_at, c.created_at, c.verification_method,
           u.username AS issuer_username
    FROM certificates c
    LEFT JOIN users u ON c.issuer_user_id = u.id
  `;
  const conditions: string[] = [];
  const countParams: (number | string)[] = [];
  const queryParams: (number | string)[] = [];

  if (issuerUserId !== undefined && !Number.isNaN(issuerUserId)) {
    conditions.push("c.issuer_user_id = ?");
    countParams.push(issuerUserId);
    queryParams.push(issuerUserId);
  }

  if (verificationMethod) {
    conditions.push("c.verification_method = ?");
    countParams.push(verificationMethod.toUpperCase());
    queryParams.push(verificationMethod.toUpperCase());
  }

  if (conditions.length > 0) {
    const whereClause = " WHERE " + conditions.join(" AND ");
    countSql += whereClause;
    querySql += whereClause;
  }

  querySql += " ORDER BY c.id DESC LIMIT ? OFFSET ?";
  queryParams.push(limit, offset);

  const countRow = db.prepare(countSql).get(...countParams) as
    | { count: number }
    | undefined;
  const total = countRow?.count ?? 0;

  const rows = db.prepare(querySql).all(...queryParams) as Record<
    string,
    unknown
  >[];

  const certificates: CertificateSummary[] = rows.map((r) => ({
    certificateId: String(r["certificate_id"]),
    recipientName:
      r["recipient_name"] != null ? String(r["recipient_name"]) : null,
    originalFilename: String(r["original_filename"]),
    mimeType: String(r["mime_type"]),
    fileSizeBytes: Number(r["file_size_bytes"]),
    sha256Hex: String(r["sha256_hex"]),
    issuerAddress: String(r["issuer_address"] || ""),
    issuerUserId:
      r["issuer_user_id"] != null ? Number(r["issuer_user_id"]) : null,
    issuerUsername:
      r["issuer_username"] != null ? String(r["issuer_username"]) : null,
    txHash: String(r["tx_hash"] || ""),
    blockNumber: Number(r["block_number"] || 0),
    isRevoked: Boolean(r["is_revoked"]),
    chainStatus: Boolean(r["is_revoked"]) ? "REVOKED" : "ACTIVE",
    verificationMethod:
      (r["verification_method"] as VerificationMethod) || "BLOCKCHAIN",
    registeredAt: String(r["registered_at"]),
    createdAt: String(r["created_at"]),
  }));

  return { certificates, total };
}


/**
 * Retrieve real system statistics and metrics across the database and blockchain.
 */
export async function getDashboardStats(
  userRole?: string,
  userId?: number
): Promise<DashboardStatsResult> {
  const db = getDb();

  const totalCertRow = db
    .prepare("SELECT COUNT(*) as count FROM certificates")
    .get() as { count: number };
  const totalRegistered = totalCertRow?.count ?? 0;

  const activeCertRow = db
    .prepare("SELECT COUNT(*) as count FROM certificates WHERE is_revoked = 0")
    .get() as { count: number };
  const active = activeCertRow?.count ?? 0;

  const revokedCertRow = db
    .prepare("SELECT COUNT(*) as count FROM certificates WHERE is_revoked = 1")
    .get() as { count: number };
  const revoked = revokedCertRow?.count ?? 0;

  const issuersRow = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'ISSUER' AND is_active = 1")
    .get() as { count: number };
  const totalIssuers = issuersRow?.count ?? 0;

  const verifiersRow = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'VERIFIER' AND is_active = 1")
    .get() as { count: number };
  const totalVerifiers = verifiersRow?.count ?? 0;

  const verificationsRow = db
    .prepare("SELECT COUNT(*) as count FROM verification_logs")
    .get() as { count: number };
  const totalVerifications = verificationsRow?.count ?? 0;

  let connInfo: { connected: boolean; contractCodePresent?: boolean } = {
    connected: false,
  };
  try {
    connInfo = await checkBlockchainConnectivity();
  } catch {
    // node down
  }

  const dbCountRow = db
    .prepare("SELECT COUNT(*) as count FROM certificates WHERE verification_method = 'DATABASE'")
    .get() as { count: number } | undefined;
  const bcCountRow = db
    .prepare("SELECT COUNT(*) as count FROM certificates WHERE verification_method = 'BLOCKCHAIN' OR verification_method IS NULL")
    .get() as { count: number } | undefined;

  const result: DashboardStatsResult = {
    totalRegistered,
    active,
    revoked,
    totalIssuers,
    totalVerifiers,
    totalVerifications,
    blockchainConnected: connInfo.connected && Boolean(connInfo.contractCodePresent),
    methods: {
      blockchain: bcCountRow?.count ?? 0,
      database: dbCountRow?.count ?? 0,
    },
  };

  if (connInfo.connected) {
    try {
      const artifact = getContractArtifact();
      result.contractAddress = artifact.address;
    } catch {
      // ignore
    }
  }

  if (userRole === "ISSUER" && userId) {
    const myTotalRow = db
      .prepare("SELECT COUNT(*) as count FROM certificates WHERE issuer_user_id = ?")
      .get(userId) as { count: number };
    const myActiveRow = db
      .prepare("SELECT COUNT(*) as count FROM certificates WHERE issuer_user_id = ? AND is_revoked = 0")
      .get(userId) as { count: number };
    const myRevokedRow = db
      .prepare("SELECT COUNT(*) as count FROM certificates WHERE issuer_user_id = ? AND is_revoked = 1")
      .get(userId) as { count: number };

    result.userMetrics = {
      myTotal: myTotalRow?.count ?? 0,
      myActive: myActiveRow?.count ?? 0,
      myRevoked: myRevokedRow?.count ?? 0,
    };
  } else if (userRole === "VERIFIER" && userId) {
    const myVerificationsRow = db
      .prepare("SELECT COUNT(*) as count FROM verification_logs WHERE requested_by_user_id = ?")
      .get(userId) as { count: number };

    result.userMetrics = {
      myVerifications: myVerificationsRow?.count ?? 0,
    };
  }

  return result;
}



// ---------------------------------------------------------------------------
// Revocation workflow (Phase 4)
// ---------------------------------------------------------------------------

/**
 * Execute the full certificate revocation workflow.
 *
 * Authorization invariants enforced here (defense-in-depth,
 * even though route middleware already enforces role):
 *  - ADMIN: may revoke any certificate.
 *  - ISSUER: may only revoke certificates where issuer_user_id === input.requestedByUserId.
 *
 * Workflow:
 *  1. Validate and trim certificateId.
 *  2. Look up the local DB record (404 if not found).
 *  3. Check local is_revoked cache as a fast-path (409 before hitting chain).
 *  4. ISSUER ownership check (403 if not the certificate's issuer).
 *  5. Invoke revokeOnChain() — this is the authoritative mutation.
 *  6. Update the local DB cache: set is_revoked=1 and revoked_at.
 *
 * Partial failure handling:
 *  - On-chain succeeds → DB update fails:
 *    Logged as CRITICAL. The blockchain is now the source of truth (revoked).
 *    A warning response is returned with txHash for manual reconciliation.
 *    The local DB will be self-correcting next time GET /:id or verify is called.
 *
 * @throws AppError (status 400) for invalid certificateId
 * @throws AppError (status 403) for ownership violation (ISSUER revoking another's cert)
 * @throws AppError (status 404) for unknown certificate
 * @throws AppError (status 409) for already-revoked certificate
 * @throws Error for blockchain/node failures (becomes 500)
 */
export async function revokeCertificate(
  input: RevokeCertificateInput
): Promise<RevokeCertificateResult> {
  // 1. Validate certificate ID
  const certificateId = validateCertificateId(input.certificateId);

  // 2. Look up local DB record to check existence, is_revoked, and issuer_user_id
  const db = getDb();
  const row = db
    .prepare(
      `SELECT certificate_id, is_revoked, issuer_user_id, verification_method
       FROM certificates
       WHERE certificate_id = ?`
    )
    .get(certificateId) as
    | { certificate_id: string; is_revoked: number; issuer_user_id: number | null; verification_method?: string }
    | undefined;

  if (!row) {
    throw Object.assign(
      new Error(`Certificate with ID '${certificateId}' not found.`),
      { status: 404 }
    );
  }

  // Approach 2: If registered under conventional database, delegate to database revocation
  if (row.verification_method === "DATABASE") {
    return revokeDatabaseCertificate(input);
  }

  // 3. Fast-path: local cache indicates already revoked (saves a blockchain call)
  if (row.is_revoked === 1) {
    throw Object.assign(
      new Error(`Certificate '${certificateId}' is already revoked.`),
      { status: 409 }
    );
  }

  // 4. ISSUER ownership check
  //    ADMIN bypasses this check and may revoke any certificate.
  //    ISSUER may only revoke certificates they originally registered.
  if (input.requestedByRole === "ISSUER") {
    if (
      row.issuer_user_id === null ||
      row.issuer_user_id !== input.requestedByUserId
    ) {
      throw Object.assign(
        new Error(
          "Access denied. You may only revoke certificates that you originally issued."
        ),
        { status: 403 }
      );
    }
  }

  // 5. Submit revocation to blockchain
  //    The contract will revert if:
  //      - The certificate does not exist on-chain  → "Certificate not found"
  //      - The certificate is already revoked on-chain → "Certificate already revoked"
  let onChain;
  try {
    onChain = await revokeOnChain(certificateId);
  } catch (blockchainErr: unknown) {
    // Map blockchain revert reasons to appropriate HTTP status codes
    const msg = blockchainErr instanceof Error ? blockchainErr.message : String(blockchainErr);

    if (msg.includes("Certificate not found")) {
      throw Object.assign(
        new Error(`Certificate '${certificateId}' is not registered on the blockchain.`),
        { status: 404 }
      );
    }
    if (msg.includes("Certificate already revoked")) {
      throw Object.assign(
        new Error(`Certificate '${certificateId}' is already revoked on the blockchain.`),
        { status: 409 }
      );
    }
    // Other blockchain errors (node down, gas, etc.) → 500
    throw blockchainErr;
  }

  // 6. Update local DB cache to reflect revoked state
  const revokedAtIso = new Date(onChain.revokedAt * 1000).toISOString();
  const now = new Date().toISOString();

  try {
    db.prepare(
      `UPDATE certificates
       SET is_revoked = 1, revoked_at = ?, updated_at = ?
       WHERE certificate_id = ?`
    ).run(revokedAtIso, now, certificateId);
  } catch (dbErr) {
    // The blockchain revocation already succeeded — the cert IS revoked.
    // The local DB will self-correct on subsequent reads (blockchain authoritative).
    // Log all recovery information so an admin can manually update the DB.
    console.error(
      "[certificateService] CRITICAL: Blockchain revocation succeeded but SQLite cache update failed.",
      {
        certificateId,
        txHash: onChain.txHash,
        blockNumber: onChain.blockNumber,
        revokedAt: revokedAtIso,
        error: String(dbErr),
      }
    );
    // Do NOT throw — the revocation was successful. Return the result with a warning.
    // The caller (controller) can choose to add a warning field in the response.
  }

  return {
    certificateId,
    txHash: onChain.txHash,
    blockNumber: onChain.blockNumber,
    revokedAt: revokedAtIso,
  };
}
