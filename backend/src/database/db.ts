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
 * - Runs the certificate table and index migrations (idempotent).
 * - Enables WAL mode for better concurrent read performance.
 * - Enables foreign key enforcement.
 *
 * This function is idempotent and safe to call multiple times
 * (CREATE TABLE IF NOT EXISTS, CREATE INDEX IF NOT EXISTS).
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

  // Run schema migrations (all idempotent)
  db.exec(CREATE_CERTIFICATES_TABLE);
  db.exec(CREATE_SHA256_INDEX);
  db.exec(CREATE_ISSUER_INDEX);
  db.exec(CREATE_REVOKED_INDEX);

  _db = db;
  return db;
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
