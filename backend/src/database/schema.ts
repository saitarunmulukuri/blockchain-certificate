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
