/**
 * database.test.ts
 *
 * Tests for the SQLite database initialization layer.
 *
 * Uses an in-memory database (':memory:') to keep tests isolated
 * and fast — no disk I/O, no cleanup required.
 */

import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  CREATE_CERTIFICATES_TABLE,
  CREATE_SHA256_INDEX,
} from "../src/database/schema.js";

/** Helper: create a fresh in-memory database with the certificate schema applied */
function createTestDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(CREATE_CERTIFICATES_TABLE);
  db.exec(CREATE_SHA256_INDEX);
  return db;
}

describe("Database — initialization", () => {
  it("can open an in-memory database", () => {
    const db = new DatabaseSync(":memory:");
    assert.ok(db, "DatabaseSync should be instantiated");
    db.close();
  });

  it("creates the certificates table without error", () => {
    const db = createTestDb();
    // If the table exists, this query returns a result
    const row = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='certificates'"
      )
      .get() as { name: string } | undefined;
    assert.strictEqual(row?.name, "certificates");
    db.close();
  });

  it("creates the sha256 index", () => {
    const db = createTestDb();
    const row = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='idx_certificates_sha256'"
      )
      .get() as { name: string } | undefined;
    assert.strictEqual(row?.name, "idx_certificates_sha256");
    db.close();
  });
});

describe("Database — certificate_id uniqueness", () => {
  it("enforces UNIQUE constraint on certificate_id", () => {
    const db = createTestDb();

    const insert = db.prepare(`
      INSERT INTO certificates
        (certificate_id, original_filename, stored_filename, sha256_hex, mime_type, file_size_bytes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    // First insert should succeed
    insert.run(
      "CERT-TEST-001",
      "cert.pdf",
      "uuid1.pdf",
      "0xaabbccdd",
      "application/pdf",
      1024
    );

    // Second insert with same certificate_id must throw
    assert.throws(() => {
      insert.run(
        "CERT-TEST-001",
        "other.pdf",
        "uuid2.pdf",
        "0xeeff0011",
        "application/pdf",
        512
      );
    }, /UNIQUE constraint failed/i);

    db.close();
  });

  it("allows different certificate_ids", () => {
    const db = createTestDb();

    const insert = db.prepare(`
      INSERT INTO certificates
        (certificate_id, original_filename, stored_filename, sha256_hex, mime_type, file_size_bytes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insert.run("CERT-A", "a.pdf", "uuid-a.pdf", "0x1111", "application/pdf", 100);
    insert.run("CERT-B", "b.pdf", "uuid-b.pdf", "0x2222", "application/pdf", 200);

    const count = (
      db.prepare("SELECT COUNT(*) as c FROM certificates").get() as { c: number }
    ).c;
    assert.strictEqual(count, 2);

    db.close();
  });
});

describe("Database — is_revoked default", () => {
  it("new certificate defaults to is_revoked = 0", () => {
    const db = createTestDb();

    db.prepare(`
      INSERT INTO certificates
        (certificate_id, original_filename, stored_filename, sha256_hex, mime_type, file_size_bytes)
      VALUES ('CERT-REV-TEST', 'r.pdf', 'uuid-r.pdf', '0x3333', 'application/pdf', 50)
    `).run();

    const row = db
      .prepare("SELECT is_revoked FROM certificates WHERE certificate_id = ?")
      .get("CERT-REV-TEST") as { is_revoked: number } | undefined;

    assert.strictEqual(row?.is_revoked, 0);
    db.close();
  });
});
