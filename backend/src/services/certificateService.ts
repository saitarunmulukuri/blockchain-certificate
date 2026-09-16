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
import { hashBuffer } from "./hashing/hashingService.js";
import { storeCertificateFile } from "./storage/storageService.js";
import {
  registerOnChain,
  OnChainRegistrationResult,
  verifyOnChain,
} from "./blockchain/blockchainService.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Input to the registration workflow */
export interface RegisterCertificateInput {
  certificateId: string;
  fileBuffer: Buffer;
  originalFilename: string;
  mimeType: string;
}

/** Successful registration result returned to the controller */
export interface RegisterCertificateResult {
  certificateId: string;
  sha256Hex: string;
  txHash: string;
  blockNumber: number;
  issuerAddress: string;
  registeredAt: string; // ISO-8601
  originalFilename: string;
  storedFilename: string;
  mimeType: string;
  fileSizeBytes: number;
}

/** The four distinct verification states */
export type VerificationStatus = "VALID" | "TAMPERED" | "REVOKED" | "NOT_FOUND";

/** Input to the verification workflow */
export interface VerifyCertificateInput {
  certificateId: string;
  fileBuffer: Buffer;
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
  txHash: string;
  blockNumber: number;
  isRevoked: boolean;
  registeredAt: string;
  createdAt: string;
}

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
  originalFilename: string;
  storedFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hex: string;
  issuerAddress: string;
  txHash: string;
  blockNumber: number;
  registeredAt: string;
}): void {
  const db = getDb();

  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO certificates (
      certificate_id,
      original_filename,
      stored_filename,
      mime_type,
      file_size_bytes,
      sha256_hex,
      issuer_address,
      tx_hash,
      block_number,
      is_revoked,
      registered_at,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
  `).run(
    params.certificateId,
    params.originalFilename,
    params.storedFilename,
    params.mimeType,
    params.fileSizeBytes,
    params.sha256Hex,
    params.issuerAddress,
    params.txHash,
    params.blockNumber,
    params.registeredAt,
    now,
    now
  );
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
      originalFilename: stored.originalFilename,
      storedFilename: stored.storedFilename,
      mimeType: stored.mimeType,
      fileSizeBytes: stored.sizeBytes,
      sha256Hex,
      issuerAddress: onChain.issuerAddress,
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
    sha256Hex,
    txHash: onChain.txHash,
    blockNumber: onChain.blockNumber,
    issuerAddress: onChain.issuerAddress,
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
  const onChain = await verifyOnChain(certificateId, submittedHash);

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
      `SELECT certificate_id, original_filename, mime_type, file_size_bytes,
              sha256_hex, issuer_address, tx_hash, block_number, is_revoked,
              registered_at, created_at
       FROM certificates
       WHERE certificate_id = ?`
    )
    .get(certificateId) as Record<string, unknown> | undefined;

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

  return {
    certificateId,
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
          originalFilename: String(row["original_filename"]),
          mimeType: String(row["mime_type"]),
          fileSizeBytes: Number(row["file_size_bytes"]),
          sha256Hex: String(row["sha256_hex"]),
          txHash: String(row["tx_hash"]),
          blockNumber: Number(row["block_number"]),
          registeredAt: String(row["registered_at"]),
          createdAt: String(row["created_at"]),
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
  offset = 0
): { certificates: CertificateSummary[]; total: number } {
  const db = getDb();
  const countRow = db
    .prepare("SELECT COUNT(*) as count FROM certificates")
    .get() as { count: number };
  const total = countRow?.count ?? 0;

  const rows = db
    .prepare(
      `SELECT certificate_id, original_filename, mime_type, file_size_bytes,
              sha256_hex, issuer_address, tx_hash, block_number, is_revoked,
              registered_at, created_at
       FROM certificates
       ORDER BY id DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset) as Record<string, unknown>[];

  const certificates: CertificateSummary[] = rows.map((r) => ({
    certificateId: String(r["certificate_id"]),
    originalFilename: String(r["original_filename"]),
    mimeType: String(r["mime_type"]),
    fileSizeBytes: Number(r["file_size_bytes"]),
    sha256Hex: String(r["sha256_hex"]),
    issuerAddress: String(r["issuer_address"]),
    txHash: String(r["tx_hash"]),
    blockNumber: Number(r["block_number"]),
    isRevoked: Boolean(r["is_revoked"]),
    registeredAt: String(r["registered_at"]),
    createdAt: String(r["created_at"]),
  }));

  return { certificates, total };
}

