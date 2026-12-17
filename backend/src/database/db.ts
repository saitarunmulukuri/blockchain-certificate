/**
 * db.ts
 *
 * SQLite database layer using Node.js built-in node:sqlite.
 *
 * Why node:sqlite instead of better-sqlite3?
 * ───────────────────────────────────────────
 * Node.js 22.5+ ships SQLite as a built-in experimental module via
 * node:sqlite.  On Node.js 24 (this project's runtime) it is stable
 * enough for production use and requires:
 *  - NO external npm package
 *  - NO Python or C++ native build toolchain (node-gyp)
 *  - NO OS-level build tools
 *
 * better-sqlite3 was attempted in Stage A and failed because the system's
 * Python installations could not be located by node-gyp.  node:sqlite
 * eliminates that entire class of dependency problem.
 *
 * API compatibility note:
 * node:sqlite exposes DatabaseSync with a synchronous API identical in
 * spirit to better-sqlite3.  Statements are prepared with .prepare() and
 * executed synchronously.  This is appropriate for an academic project
 * running a single-process server.
 */

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DATABASE_FILE } from "../config/env.js";
import {
  CREATE_CERTIFICATES_TABLE,
  CREATE_SHA256_INDEX,
  CREATE_ISSUER_INDEX,
  CREATE_REVOKED_INDEX,
  CREATE_USERS_TABLE,
  CREATE_USERS_ROLE_INDEX,
  CREATE_USERS_ACTIVE_INDEX,
  CREATE_VERIFICATION_LOGS_TABLE,
  CREATE_VERIFICATION_LOGS_CERT_INDEX,
  CREATE_VERIFICATION_LOGS_USER_INDEX,
  CREATE_VERIFICATION_LOGS_OUTCOME_INDEX,
  CHECK_ISSUER_USER_ID_COLUMN,
  ALTER_CERTIFICATES_ADD_ISSUER_USER_ID,
  CREATE_CERTIFICATES_ISSUER_USER_INDEX,
  CHECK_RECIPIENT_NAME_COLUMN,
  ALTER_CERTIFICATES_ADD_RECIPIENT_NAME,
  CREATE_SYSTEM_METADATA_TABLE,
  CHECK_VERIFICATION_METHOD_COLUMN,
  ALTER_CERTIFICATES_ADD_VERIFICATION_METHOD,
  CREATE_CERTIFICATES_METHOD_INDEX,
  CHECK_VERIFICATION_LOGS_METHOD_COLUMN,
  ALTER_VERIFICATION_LOGS_ADD_METHOD,
} from "./schema.js";

/** Singleton database connection */
let _db: DatabaseSync | null = null;

/**
 * Return the singleton DatabaseSync instance.
 * Throws if initializeDatabase() has not been called yet.
 */
export function getDb(): DatabaseSync {
  if (!_db) {
    throw new Error(
      "Database has not been initialized. Call initializeDatabase() first."
    );
  }
  return _db;
}

/**
 * Initialize the SQLite database.
 *
 * - Creates the database file directory if it does not exist.
 * - Opens the database (creates the file if absent).
 * - Runs all schema migrations in order (idempotent):
 *     Phase 0 — certificates table + indexes (original schema)
 *     Phase 1a — users table + indexes
 *     Phase 1b — verification_logs table + indexes
 *     Phase 1c — ALTER certificates ADD COLUMN issuer_user_id (if absent)
 * - Enables WAL mode for better concurrent read performance.
 * - Enables foreign key enforcement.
 *
 * All migrations use CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS
 * where possible. The ALTER TABLE is guarded by a pragma check.
 *
 * @param dbPath - Optional override for the database file path (used in tests)
 */
export function initializeDatabase(dbPath?: string): DatabaseSync {
  const filePath = dbPath ?? DATABASE_FILE;

  // Ensure parent directory exists
  mkdirSync(path.dirname(filePath), { recursive: true });

  const db = new DatabaseSync(filePath);

  // Performance and safety pragmas
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");

  // ── Phase 0: Certificate table (original schema) ──────────────────────────
  db.exec(CREATE_CERTIFICATES_TABLE);
  db.exec(CREATE_SHA256_INDEX);
  db.exec(CREATE_ISSUER_INDEX);
  db.exec(CREATE_REVOKED_INDEX);

  // ── Phase 1a: Application users table ─────────────────────────────────────
  db.exec(CREATE_USERS_TABLE);
  db.exec(CREATE_USERS_ROLE_INDEX);
  db.exec(CREATE_USERS_ACTIVE_INDEX);

  // ── Phase 1b: Verification audit log table ────────────────────────────────
  db.exec(CREATE_VERIFICATION_LOGS_TABLE);
  db.exec(CREATE_VERIFICATION_LOGS_CERT_INDEX);
  db.exec(CREATE_VERIFICATION_LOGS_USER_INDEX);
  db.exec(CREATE_VERIFICATION_LOGS_OUTCOME_INDEX);

  // ── Phase 1c: Add issuer_user_id FK to existing certificates table ─────────
  // Cannot use IF NOT EXISTS with ALTER TABLE — check via pragma first.
  const col = db
    .prepare(CHECK_ISSUER_USER_ID_COLUMN)
    .get() as { cnt: number } | undefined;
  if (!col || col.cnt === 0) {
    db.exec(ALTER_CERTIFICATES_ADD_ISSUER_USER_ID);
    db.exec(CREATE_CERTIFICATES_ISSUER_USER_INDEX);
  }

  // ── Phase 1d: Add recipient_name to existing certificates table ─────────────
  const recipientCol = db
    .prepare(CHECK_RECIPIENT_NAME_COLUMN)
    .get() as { cnt: number } | undefined;
  if (!recipientCol || recipientCol.cnt === 0) {
    db.exec(ALTER_CERTIFICATES_ADD_RECIPIENT_NAME);
  }

  // ── Phase 1e: System metadata table (deployment fingerprint & state) ───────
  db.exec(CREATE_SYSTEM_METADATA_TABLE);

  // ── Phase 1f: Add verification_method column to certificates table ─────────
  const methodCol = db
    .prepare(CHECK_VERIFICATION_METHOD_COLUMN)
    .get() as { cnt: number } | undefined;
  if (!methodCol || methodCol.cnt === 0) {
    db.exec(ALTER_CERTIFICATES_ADD_VERIFICATION_METHOD);
    db.exec(CREATE_CERTIFICATES_METHOD_INDEX);
  }

  // ── Phase 1g: Add verification_method column to verification_logs table ────
  const logMethodCol = db
    .prepare(CHECK_VERIFICATION_LOGS_METHOD_COLUMN)
    .get() as { cnt: number } | undefined;
  if (!logMethodCol || logMethodCol.cnt === 0) {
    db.exec(ALTER_VERIFICATION_LOGS_ADD_METHOD);
  }

  _db = db;
  return db;
}

/**
 * Get a value from the system_metadata table by key.
 */
export function getSystemMetadata(key: string): string | null {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM system_metadata WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

/**
 * Set or update a value in the system_metadata table.
 */
export function setSystemMetadata(key: string, value: string): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO system_metadata (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at
  `).run(key, value, now);
}

/**
 * Close the database connection.
 * Used during graceful shutdown.
 */
export function closeDatabase(): void {
  if (_db) {
    _db.close();
    _db = null;
  }
}

