/**
 * databaseCertificateService.ts
 *
 * Approach 2: Conventional Centralized Database Certificate Verification.
 *
 * Implements the same certificate registration, verification, and revocation
 * problem using a centralized relational database (SQLite) instead of a
 * blockchain smart contract.
 *
 * Key Architectural Differences from Approach 1 (Blockchain):
 * ─────────────────────────────────────────────────────────────────────
 * Approach 1 (Blockchain):
 *   PDF → SHA-256 → Smart Contract on Ethereum/Hardhat → Consensus/Mining
 *   Source of Truth: Immutable blockchain ledger
 *
 * Approach 2 (Conventional Database):
 *   PDF → SHA-256 → Centralized SQLite record
 *   Source of Truth: Centralized application database
 *
 * Both approaches share:
 *  - Same SHA-256 hashing algorithm (hashBuffer)
 *  - Same off-chain storage pattern (storeCertificateFile)
 *  - Same RBAC model (ADMIN, ISSUER, VERIFIER)
 *  - Same four outcome states (VALID, TAMPERED, REVOKED, NOT_FOUND)
 * ─────────────────────────────────────────────────────────────────────
 */

import { getDb } from "../../database/db.js";
import { CHECK_RECIPIENT_NAME_COLUMN } from "../../database/schema.js";
import { hashBuffer } from "../hashing/hashingService.js";
import { storeCertificateFile } from "../storage/storageService.js";
import type {
  RegisterCertificateInput,
  RegisterCertificateResult,
  VerifyCertificateInput,
  VerifyCertificateResult,
  VerificationStatus,
  RevokeCertificateInput,
  RevokeCertificateResult,
  CertificateDetailsResult,
} from "../../types/certificate.js";
import type { VerificationLogOutcome } from "../../types/auth.js";

const CERT_ID_MAX_LENGTH = 256;

function validateCertificateId(certificateId: unknown): string {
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
// Database Certificate Registration (Approach 2)
// ---------------------------------------------------------------------------

/**
 * Register a certificate using the conventional database approach.
 *
 * Workflow:
 *  1. Validate certificateId.
 *  2. Check for duplicate certificate ID in SQLite.
 *  3. Compute authoritative SHA-256 fingerprint from uploaded file bytes.
 *  4. Store the original document in server off-chain storage.
 *  5. Persist the trusted record directly to SQLite with verification_method='DATABASE'.
 *  6. No blockchain interaction is performed.
 *
 * @throws AppError (status 400) for invalid certificateId
 * @throws AppError (status 409) for duplicate certificateId
 */
export async function registerDatabaseCertificate(
  input: RegisterCertificateInput
): Promise<RegisterCertificateResult> {
  // 1. Validate certificate ID
  const certificateId = validateCertificateId(input.certificateId);
  const issuerUserId = input.issuerUserId ?? null;

  // 2. Check for duplicate in SQLite
  const db = getDb();
  const existing = db
    .prepare("SELECT id, certificate_id FROM certificates WHERE certificate_id = ?")
    .get(certificateId) as Record<string, unknown> | undefined;

  if (existing) {
    throw Object.assign(
      new Error(`Certificate with ID '${certificateId}' is already registered.`),
      { status: 409 }
    );
  }

  // 3. Compute SHA-256 fingerprint from file bytes
  const { hex: sha256Hex } = hashBuffer(input.fileBuffer);

  // 4. Store file to server repository
  const stored = await storeCertificateFile(
    input.fileBuffer,
    input.originalFilename,
    input.mimeType
  );

  // 5. Persist trusted record to SQLite
  const now = new Date().toISOString();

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
        updated_at,
        verification_method
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, '', 0, 0, ?, ?, ?, 'DATABASE')
    `).run(
      certificateId,
      input.recipientName ?? null,
      stored.originalFilename,
      stored.storedFilename,
      stored.mimeType,
      stored.sizeBytes,
      sha256Hex,
      issuerUserId,
      now,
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
        updated_at,
        verification_method
      ) VALUES (?, ?, ?, ?, ?, ?, '', ?, '', 0, 0, ?, ?, ?, 'DATABASE')
    `).run(
      certificateId,
      stored.originalFilename,
      stored.storedFilename,
      stored.mimeType,
      stored.sizeBytes,
      sha256Hex,
      issuerUserId,
      now,
      now,
      now
    );
  }

  return {
    certificateId,
    recipientName: input.recipientName ?? null,
    sha256Hex,
    txHash: "",
    blockNumber: 0,
    issuerAddress: "",
    issuerUserId,
    registeredAt: now,
    originalFilename: stored.originalFilename,
    storedFilename: stored.storedFilename,
    mimeType: stored.mimeType,
    fileSizeBytes: stored.sizeBytes,
    verificationMethod: "DATABASE",
    trustedRecord: "SQLite Database",
  };
}

// ---------------------------------------------------------------------------
// Database Certificate Verification (Approach 2)
// ---------------------------------------------------------------------------

/**
 * Verify a certificate document against the centralized SQLite database.
 *
 * Workflow:
 *  1. Validate certificate ID.
 *  2. Compute SHA-256 fingerprint in-memory from the uploaded document bytes.
 *  3. Find the registered record in SQLite where verification_method = 'DATABASE'.
 *  4. Compare the submitted hash with the database-stored hash.
 *  5. Evaluate revocation status.
 *  6. Record audit log entry in verification_logs with verification_method = 'DATABASE'.
 *
 * Result states:
 *  - VALID:     record exists in DB && submitted hash matches stored hash && not revoked
 *  - TAMPERED:  record exists in DB && submitted hash does not match stored hash
 *  - REVOKED:   record exists in DB && certificate is marked is_revoked = 1
 *  - NOT_FOUND: no corresponding database record exists for this identifier
 *
 * @throws AppError (status 400) for missing/invalid input
 */
export async function verifyDatabaseCertificate(
  input: VerifyCertificateInput
): Promise<VerifyCertificateResult> {
  // 1. Validate certificate ID
  const certificateId = validateCertificateId(input.certificateId);

  // 2. Compute SHA-256 from uploaded file bytes
  const { hex: submittedHash } = hashBuffer(input.fileBuffer);

  // 3. Query SQLite for trusted record under Approach 2
  const db = getDb();
  const row = db
    .prepare(`
      SELECT c.certificate_id, c.recipient_name, c.sha256_hex, c.is_revoked,
             c.issuer_user_id, c.registered_at, c.verification_method,
             u.username AS issuer_username
      FROM certificates c
      LEFT JOIN users u ON c.issuer_user_id = u.id
      WHERE c.certificate_id = ? AND c.verification_method = 'DATABASE'
    `)
    .get(certificateId) as
    | {
        certificate_id: string;
        recipient_name: string | null;
        sha256_hex: string;
        is_revoked: number;
        issuer_user_id: number | null;
        registeredAt?: string;
        registered_at: string;
        verification_method: string;
        issuer_username: string | null;
      }
    | undefined;

  // 4. Interpret status
  let status: VerificationStatus;
  let exists = false;
  let hashMatches = false;
  let revoked = false;
  let message: string;

  if (!row) {
    status = "NOT_FOUND";
    exists = false;
    hashMatches = false;
    revoked = false;
    message =
      "No corresponding registered certificate record was found in the conventional database.";
  } else {
    exists = true;
    revoked = Boolean(row.is_revoked);
    hashMatches =
      row.sha256_hex.toLowerCase() === submittedHash.toLowerCase();

    if (!hashMatches) {
      status = "TAMPERED";
      message =
        "Cryptographic fingerprint mismatch against stored database record.";
    } else if (revoked) {
      status = "REVOKED";
      message =
        "This certificate is registered in the database but has been marked as revoked.";
    } else {
      status = "VALID";
      message =
        "Certificate fingerprint matches conventional database record.";
    }
  }

  // 5. Record verification audit log
  try {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO verification_logs (
        certificate_id,
        outcome,
        submitted_hash,
        requested_by_user_id,
        request_ip,
        created_at,
        verification_method
      ) VALUES (?, ?, ?, ?, ?, ?, 'DATABASE')
    `).run(
      certificateId,
      status as VerificationLogOutcome,
      submittedHash,
      input.requestedByUserId ?? null,
      input.requestIp ?? null,
      now
    );
  } catch (logErr) {
    console.warn(
      "[databaseCertificateService] Failed to write verification audit log:",
      logErr
    );
  }

  const result: VerifyCertificateResult = {
    certificateId,
    status,
    exists,
    hashMatches,
    revoked,
    submittedHash,
    storedHash: row ? row.sha256_hex : undefined,
    recipientName: row ? row.recipient_name : null,
    issuerUsername: row ? row.issuer_username : null,
    registeredAt: row ? row.registered_at : undefined,
    verificationMethod: "DATABASE",
    trustedRecord: "SQLite Database",
    verificationSource: "Centralized Database",
    message,
  };

  return result;
}

// ---------------------------------------------------------------------------
// Database Certificate Revocation (Approach 2)
// ---------------------------------------------------------------------------

/**
 * Revoke a certificate in the conventional database.
 *
 * Workflow:
 *  1. Validate certificate ID.
 *  2. Find SQLite record.
 *  3. Verify certificate is registered under Approach 2 (DATABASE).
 *  4. Check if already revoked (409 Conflict).
 *  5. Enforce RBAC ownership (ADMIN can revoke any; ISSUER can only revoke own).
 *  6. Update SQLite record: is_revoked = 1, revoked_at = now.
 *  7. No blockchain interaction is performed.
 *
 * @throws AppError (status 400) for invalid certificateId or wrong verification method
 * @throws AppError (status 403) for ownership violation (ISSUER revoking other's cert)
 * @throws AppError (status 404) for certificate not found
 * @throws AppError (status 409) for already-revoked certificate
 */
export async function revokeDatabaseCertificate(
  input: RevokeCertificateInput
): Promise<RevokeCertificateResult> {
  const certificateId = validateCertificateId(input.certificateId);
  const db = getDb();

  const row = db
    .prepare(`
      SELECT certificate_id, is_revoked, issuer_user_id, verification_method
      FROM certificates
      WHERE certificate_id = ?
    `)
    .get(certificateId) as
    | {
        certificate_id: string;
        is_revoked: number;
        issuer_user_id: number | null;
        verification_method: string;
      }
    | undefined;

  if (!row) {
    throw Object.assign(
      new Error(`Certificate with ID '${certificateId}' not found.`),
      { status: 404 }
    );
  }

  if (row.verification_method !== "DATABASE") {
    throw Object.assign(
      new Error(
        `Certificate '${certificateId}' is registered under blockchain verification. Use blockchain revocation instead.`
      ),
      { status: 400 }
    );
  }

  if (row.is_revoked === 1) {
    throw Object.assign(
      new Error(`Certificate '${certificateId}' is already revoked.`),
      { status: 409 }
    );
  }

  // RBAC ownership check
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

  const now = new Date().toISOString();

  db.prepare(`
    UPDATE certificates
    SET is_revoked = 1, revoked_at = ?, updated_at = ?
    WHERE certificate_id = ?
  `).run(now, now, certificateId);

  return {
    certificateId,
    txHash: "",
    blockNumber: 0,
    revokedAt: now,
    verificationMethod: "DATABASE",
  };
}

// ---------------------------------------------------------------------------
// Database Certificate Details (Approach 2)
// ---------------------------------------------------------------------------

/**
 * Retrieve certificate details for a database-registered certificate.
 */
export async function getDatabaseCertificateDetails(
  rawId: string
): Promise<CertificateDetailsResult> {
  const certificateId = validateCertificateId(rawId);
  const db = getDb();

  const row = db
    .prepare(`
      SELECT c.certificate_id, c.recipient_name, c.original_filename, c.mime_type, c.file_size_bytes,
             c.sha256_hex, c.issuer_address, c.issuer_user_id, c.tx_hash, c.block_number, c.is_revoked,
             c.registered_at, c.created_at, c.revoked_at, c.verification_method,
             u.username AS issuer_username
      FROM certificates c
      LEFT JOIN users u ON c.issuer_user_id = u.id
      WHERE c.certificate_id = ?
    `)
    .get(certificateId) as Record<string, unknown> | undefined;

  if (!row) {
    throw Object.assign(
      new Error(`Certificate with ID '${certificateId}' not found.`),
      { status: 404 }
    );
  }

  const isRevoked = Boolean(row["is_revoked"]);

  return {
    certificateId,
    chainStatus: isRevoked ? "REVOKED" : "ACTIVE",
    verificationMethod: "DATABASE",
    trustedRecord: "SQLite Database",
    blockchain: {
      exists: false,
      revoked: false,
    },
    local: {
      recipientName:
        row["recipient_name"] != null ? String(row["recipient_name"]) : null,
      issuerUsername:
        row["issuer_username"] != null ? String(row["issuer_username"]) : null,
      originalFilename: String(row["original_filename"]),
      mimeType: String(row["mime_type"]),
      fileSizeBytes: Number(row["file_size_bytes"]),
      sha256Hex: String(row["sha256_hex"]),
      txHash: "",
      blockNumber: 0,
      issuerUserId:
        row["issuer_user_id"] != null ? Number(row["issuer_user_id"]) : null,
      registeredAt: String(row["registered_at"]),
      createdAt: String(row["created_at"]),
      isRevoked,
      revokedAt: row["revoked_at"] != null ? String(row["revoked_at"]) : null,
      verificationMethod: "DATABASE",
    },
  };
}
