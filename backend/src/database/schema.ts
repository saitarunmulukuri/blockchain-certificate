/**
 * schema.ts
 *
 * SQLite schema definition for the certificate registry application.
 *
 * Design notes:
 * ─────────────────────────────────────────────────────────────────────
 * This table stores LOCAL APPLICATION METADATA only.
 * It does NOT duplicate blockchain state — the authoritative record
 * of a certificate's hash, issuer, and revocation status lives on-chain.
 *
 * The table records:
 *  - What file was uploaded (original name, stored name, MIME type, size)
 *  - What hash was computed from it (sha256_hex)
 *  - What certificate ID was assigned by the issuer
 *  - Which blockchain transaction registered it (tx_hash)
 *  - Whether the backend is aware of a revocation (is_revoked — local cache)
 *  - Timestamps for record management
 *
 * The blockchain remains the source of truth for cryptographic verification.
 * This local DB supports fast queries (list all, lookup by ID) without
 * hitting the chain for every request.
 * ─────────────────────────────────────────────────────────────────────
 */

export const CREATE_CERTIFICATES_TABLE = `
  CREATE TABLE IF NOT EXISTS certificates (
    -- Internal database primary key
    id              INTEGER PRIMARY KEY AUTOINCREMENT,

    -- Certificate identifier (must be unique — used as on-chain key)
    certificate_id  TEXT    NOT NULL UNIQUE,

    -- File metadata (off-chain storage record)
    original_filename TEXT  NOT NULL,
    stored_filename   TEXT  NOT NULL,
    mime_type         TEXT  NOT NULL DEFAULT 'application/octet-stream',
    file_size_bytes   INTEGER NOT NULL DEFAULT 0,

    -- Cryptographic integrity
    sha256_hex      TEXT    NOT NULL,

    -- Issuer information (Ethereum address of the contract owner who registered)
    issuer_address  TEXT    NOT NULL DEFAULT '',

    -- Blockchain transaction reference
    tx_hash         TEXT    NOT NULL DEFAULT '',
    block_number    INTEGER NOT NULL DEFAULT 0,

    -- Local revocation cache
    -- NOTE: blockchain is authoritative; this mirrors the on-chain state
    --       and is updated when a revocation is performed or detected.
    is_revoked      INTEGER NOT NULL DEFAULT 0 CHECK (is_revoked IN (0, 1)),

    -- Record timestamps (ISO-8601 strings stored as TEXT per SQLite best practice)
    registered_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    revoked_at      TEXT,
    created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  ) STRICT
`;

export const CREATE_SHA256_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_certificates_sha256
  ON certificates (sha256_hex)
`;

export const CREATE_ISSUER_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_certificates_issuer
  ON certificates (issuer_address)
`;

export const CREATE_REVOKED_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_certificates_revoked
  ON certificates (is_revoked)
`;

// ---------------------------------------------------------------------------
// Application users table
// ---------------------------------------------------------------------------

/**
 * Stores application-level user accounts (ADMIN / ISSUER / VERIFIER).
 *
 * IMPORTANT: These are NOT Ethereum accounts.
 * The blockchain owner wallet and private key are managed exclusively by
 * the backend configuration.  Application users never receive or use the
 * OWNER_PRIVATE_KEY.
 *
 * password_hash format: "<N>$<r>$<p>$<saltHex>$<derivedKeyHex>"
 * Produced by the passwordService (scrypt, Node.js native crypto).
 */
export const CREATE_USERS_TABLE = `
  CREATE TABLE IF NOT EXISTS users (
    -- Internal primary key
    id               INTEGER PRIMARY KEY AUTOINCREMENT,

    -- Login identity
    username         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    email            TEXT             UNIQUE COLLATE NOCASE,

    -- Credential (scrypt hash, never plaintext)
    password_hash    TEXT    NOT NULL,

    -- RBAC role: ADMIN | ISSUER | VERIFIER
    role             TEXT    NOT NULL DEFAULT 'VERIFIER'
                     CHECK (role IN ('ADMIN', 'ISSUER', 'VERIFIER')),

    -- Account state
    is_active        INTEGER NOT NULL DEFAULT 1
                     CHECK (is_active IN (0, 1)),

    -- Timestamps (ISO-8601 TEXT)
    created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  ) STRICT
`;

export const CREATE_USERS_ROLE_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_users_role
  ON users (role)
`;

export const CREATE_USERS_ACTIVE_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_users_is_active
  ON users (is_active)
`;

// ---------------------------------------------------------------------------
// Verification audit log table
// ---------------------------------------------------------------------------

/**
 * Append-only audit log of every certificate verification attempt.
 *
 * certificate_id  — The ID that was submitted (may not exist on-chain)
 * outcome         — Result: VALID | TAMPERED | REVOKED | NOT_FOUND | ERROR
 * submitted_hash  — The SHA-256 hex computed from the uploaded file
 * requested_by    — FK to users.id (NULL if request was unauthenticated)
 * request_ip      — Remote IP address for abuse detection
 * created_at      — When the verification was performed (ISO-8601)
 */
export const CREATE_VERIFICATION_LOGS_TABLE = `
  CREATE TABLE IF NOT EXISTS verification_logs (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,

    certificate_id     TEXT    NOT NULL,
    outcome            TEXT    NOT NULL
                       CHECK (outcome IN ('VALID','TAMPERED','REVOKED','NOT_FOUND','ERROR')),
    submitted_hash     TEXT    NOT NULL DEFAULT '',
    requested_by_user_id INTEGER,
    request_ip         TEXT,
    created_at         TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),

    FOREIGN KEY (requested_by_user_id) REFERENCES users (id) ON DELETE SET NULL
  ) STRICT
`;

export const CREATE_VERIFICATION_LOGS_CERT_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_verification_logs_certificate_id
  ON verification_logs (certificate_id)
`;

export const CREATE_VERIFICATION_LOGS_USER_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_verification_logs_user_id
  ON verification_logs (requested_by_user_id)
`;

export const CREATE_VERIFICATION_LOGS_OUTCOME_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_verification_logs_outcome
  ON verification_logs (outcome)
`;

// ---------------------------------------------------------------------------
// Alter certificates: add issuer_user_id column (idempotent via schema check)
// ---------------------------------------------------------------------------

/**
 * SQL to check whether issuer_user_id already exists in the certificates table.
 * Used by initializeDatabase() to decide whether the ALTER TABLE is needed.
 */
export const CHECK_ISSUER_USER_ID_COLUMN = `
  SELECT COUNT(*) as cnt
  FROM pragma_table_info('certificates')
  WHERE name = 'issuer_user_id'
`;

/**
 * Adds the issuer_user_id FK column to certificates.
 * NULL for certificates registered before auth was introduced.
 * Only executed if the column does not already exist.
 */
export const ALTER_CERTIFICATES_ADD_ISSUER_USER_ID = `
  ALTER TABLE certificates
  ADD COLUMN issuer_user_id INTEGER REFERENCES users (id) ON DELETE SET NULL
`;

export const CREATE_CERTIFICATES_ISSUER_USER_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_certificates_issuer_user_id
  ON certificates (issuer_user_id)
`;

// ---------------------------------------------------------------------------
// Alter certificates: add recipient_name column (idempotent via schema check)
// ---------------------------------------------------------------------------

/**
 * SQL to check whether recipient_name already exists in the certificates table.
 */
export const CHECK_RECIPIENT_NAME_COLUMN = `
  SELECT COUNT(*) as cnt
  FROM pragma_table_info('certificates')
  WHERE name = 'recipient_name'
`;

/**
 * Adds the recipient_name column to certificates.
 * NULL for certificates registered without a designated recipient.
 */
export const ALTER_CERTIFICATES_ADD_RECIPIENT_NAME = `
  ALTER TABLE certificates
  ADD COLUMN recipient_name TEXT DEFAULT NULL
`;

// ---------------------------------------------------------------------------
// System metadata table (for tracking deployment fingerprint & chain state)
// ---------------------------------------------------------------------------

export const CREATE_SYSTEM_METADATA_TABLE = `
  CREATE TABLE IF NOT EXISTS system_metadata (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  ) STRICT
`;

// ---------------------------------------------------------------------------
// Alter certificates: add verification_method column (idempotent via schema check)
// ---------------------------------------------------------------------------

export const CHECK_VERIFICATION_METHOD_COLUMN = `
  SELECT COUNT(*) as cnt
  FROM pragma_table_info('certificates')
  WHERE name = 'verification_method'
`;

export const ALTER_CERTIFICATES_ADD_VERIFICATION_METHOD = `
  ALTER TABLE certificates
  ADD COLUMN verification_method TEXT NOT NULL DEFAULT 'BLOCKCHAIN'
`;

export const CREATE_CERTIFICATES_METHOD_INDEX = `
  CREATE INDEX IF NOT EXISTS idx_certificates_verification_method
  ON certificates (verification_method)
`;

// ---------------------------------------------------------------------------
// Alter verification_logs: add verification_method column (idempotent via schema check)
// ---------------------------------------------------------------------------

export const CHECK_VERIFICATION_LOGS_METHOD_COLUMN = `
  SELECT COUNT(*) as cnt
  FROM pragma_table_info('verification_logs')
  WHERE name = 'verification_method'
`;

export const ALTER_VERIFICATION_LOGS_ADD_METHOD = `
  ALTER TABLE verification_logs
  ADD COLUMN verification_method TEXT NOT NULL DEFAULT 'BLOCKCHAIN'
`;



