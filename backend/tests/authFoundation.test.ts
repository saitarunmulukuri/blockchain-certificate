/**
 * authFoundation.test.ts
 *
 * Integration tests for:
 *   - Phase 1 database migrations (users + verification_logs tables)
 *   - authService: createUser, findUserByUsername, findUserById, listUsers
 *   - seedInitialAdmin: idempotency and credential behaviour
 *
 * All tests use an in-memory SQLite database initialised via
 * initializeDatabase(':memory:') to ensure complete isolation.
 */

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { initializeDatabase, closeDatabase } from "../src/database/db.js";
import {
  createUser,
  findUserByUsername,
  findUserById,
  listUsers,
  seedInitialAdmin,
} from "../src/services/auth/authService.js";
import { verifyPassword } from "../src/services/auth/passwordService.js";
import {
  JWT_EXPIRES_IN,
  getJwtSecret,
  getInitialAdminUsername,
  getInitialAdminPassword,
} from "../src/config/env.js";
import {
  recordVerificationLog,
  getVerificationLogs,
  listCertificates,
} from "../src/services/certificateService.js";


// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Open a fresh in-memory database for each describe block. */
function openTestDb(): DatabaseSync {
  return initializeDatabase(":memory:");
}

// ---------------------------------------------------------------------------
// Database migration tests
// ---------------------------------------------------------------------------

describe("authFoundation — schema migrations", () => {
  let db: DatabaseSync;

  before(() => {
    db = openTestDb();
  });

  after(() => {
    closeDatabase();
  });

  it("creates the users table", () => {
    const row = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
      )
      .get() as { name: string } | undefined;
    assert.strictEqual(row?.name, "users");
  });

  it("creates the verification_logs table", () => {
    const row = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='verification_logs'"
      )
      .get() as { name: string } | undefined;
    assert.strictEqual(row?.name, "verification_logs");
  });

  it("creates the idx_users_role index", () => {
    const row = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='idx_users_role'"
      )
      .get() as { name: string } | undefined;
    assert.strictEqual(row?.name, "idx_users_role");
  });

  it("creates the idx_verification_logs_certificate_id index", () => {
    const row = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='idx_verification_logs_certificate_id'"
      )
      .get() as { name: string } | undefined;
    assert.strictEqual(row?.name, "idx_verification_logs_certificate_id");
  });

  it("adds the issuer_user_id column to certificates", () => {
    const col = db
      .prepare(
        "SELECT COUNT(*) as cnt FROM pragma_table_info('certificates') WHERE name='issuer_user_id'"
      )
      .get() as { cnt: number };
    assert.strictEqual(col.cnt, 1, "issuer_user_id column must exist");
  });

  it("users role column enforces CHECK constraint", () => {
    assert.throws(() => {
      db.prepare(
        "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)"
      ).run("baduser", "fakehash", "SUPERUSER");
    }, /CHECK constraint failed/i);
  });

  it("migration is idempotent: calling initializeDatabase twice does not error", () => {
    assert.doesNotThrow(() => {
      initializeDatabase(":memory:");
      closeDatabase();
      // re-open the original in-memory db is gone; just verify re-init on same path succeeds
    });
  });
});

// ---------------------------------------------------------------------------
// createUser / findUserByUsername / findUserById / listUsers
// ---------------------------------------------------------------------------

describe("authFoundation — user CRUD", () => {
  before(() => {
    openTestDb();
  });

  after(() => {
    closeDatabase();
  });

  it("creates an ISSUER user and returns a User object without password_hash", async () => {
    const user = await createUser({
      username: "alice",
      password: "AlicePass1!",
      role: "ISSUER",
    });
    assert.strictEqual(user.username, "alice");
    assert.strictEqual(user.role, "ISSUER");
    assert.strictEqual(user.isActive, true);
    assert.ok(user.id > 0, "id must be a positive integer");
    assert.ok(!("passwordHash" in user), "password hash must not be returned");
  });

  it("creates a VERIFIER user with an email", async () => {
    const user = await createUser({
      username: "bob",
      email: "bob@example.com",
      password: "BobPass1234",
      role: "VERIFIER",
    });
    assert.strictEqual(user.email, "bob@example.com");
    assert.strictEqual(user.role, "VERIFIER");
  });

  it("findUserByUsername returns UserWithCredentials including passwordHash", async () => {
    const found = findUserByUsername("alice");
    assert.ok(found, "alice must be found");
    assert.strictEqual(found.username, "alice");
    assert.ok(
      typeof found.passwordHash === "string" && found.passwordHash.length > 0,
      "passwordHash must be present in the internal type"
    );
  });

  it("does not place issuerUserId on User or UserWithCredentials", async () => {
    const found = findUserByUsername("alice");
    assert.ok(found);
    assert.strictEqual(
      "issuerUserId" in found,
      false,
      "issuerUserId must NOT be present on user credentials"
    );
  });



  it("findUserByUsername is case-insensitive", async () => {
    const found = findUserByUsername("ALICE");
    assert.ok(found, "case-insensitive lookup must find alice");
    assert.strictEqual(found?.username, "alice");
  });

  it("findUserByUsername returns null for an unknown username", () => {
    const found = findUserByUsername("nobody");
    assert.strictEqual(found, null);
  });

  it("findUserById returns the correct user", async () => {
    const alice = findUserByUsername("alice");
    assert.ok(alice);
    const found = findUserById(alice.id);
    assert.ok(found);
    assert.strictEqual(found.username, "alice");
    assert.ok(!("passwordHash" in found), "findUserById must strip passwordHash");
  });

  it("findUserById returns null for a non-existent id", () => {
    const found = findUserById(999999);
    assert.strictEqual(found, null);
  });

  it("listUsers returns all users", async () => {
    const users = listUsers();
    const usernames = users.map((u) => u.username);
    assert.ok(usernames.includes("alice"), "alice must appear in list");
    assert.ok(usernames.includes("bob"), "bob must appear in list");
  });

  it("rejects a duplicate username with status 409", async () => {
    await assert.rejects(
      () =>
        createUser({
          username: "alice",
          password: "AnotherPass1!",
          role: "VERIFIER",
        }),
      (err: Error & { status?: number }) => {
        assert.ok(/already taken/i.test(err.message));
        assert.strictEqual(err.status, 409);
        return true;
      }
    );
  });

  it("stored password hash verifies correctly", async () => {
    const password = "AlicePass1!";
    const found = findUserByUsername("alice");
    assert.ok(found);
    const matches = await verifyPassword(password, found.passwordHash);
    assert.strictEqual(matches, true);
  });

  it("stored password hash does not match a wrong password", async () => {
    const found = findUserByUsername("alice");
    assert.ok(found);
    const matches = await verifyPassword("wrongpassword", found.passwordHash);
    assert.strictEqual(matches, false);
  });
});

// ---------------------------------------------------------------------------
// seedInitialAdmin
// ---------------------------------------------------------------------------

describe("authFoundation — seedInitialAdmin", () => {
  before(() => {
    openTestDb();
    // Clear any inherited env vars that would interfere
    delete process.env["ADMIN_USERNAME"];
    delete process.env["ADMIN_EMAIL"];
    delete process.env["ADMIN_PASSWORD"];
  });

  after(() => {
    closeDatabase();
  });

  it("creates an admin account on first call", async () => {
    const result = await seedInitialAdmin();
    assert.strictEqual(result.created, true);
    assert.ok(result.username.length > 0);
  });

  it("the seeded admin has role ADMIN", () => {
    const admin = findUserByUsername("admin");
    assert.ok(admin, "admin must exist in DB");
    assert.strictEqual(admin.role, "ADMIN");
  });

  it("the seeded admin has a valid scrypt hash", () => {
    const admin = findUserByUsername("admin");
    assert.ok(admin);
    const parts = admin.passwordHash.split("$");
    assert.strictEqual(parts.length, 5, "Hash must be in N$r$p$salt$key format");
  });

  it("is idempotent: second call returns created=false", async () => {
    const result = await seedInitialAdmin();
    assert.strictEqual(result.created, false);
    assert.ok(result.username.length > 0);
  });

  it("only one ADMIN exists after multiple bootstrap calls", async () => {
    await seedInitialAdmin();
    await seedInitialAdmin();
    const users = listUsers();
    const admins = users.filter((u) => u.role === "ADMIN");
    assert.strictEqual(admins.length, 1, "Exactly one ADMIN must exist");
  });

  it("respects ADMIN_PASSWORD env variable", async () => {
    // Re-initialise with a fresh DB
    closeDatabase();
    openTestDb();

    const customPassword = "CustomAdmin1!";
    process.env["ADMIN_USERNAME"] = "sysadmin";
    process.env["ADMIN_PASSWORD"] = customPassword;

    const result = await seedInitialAdmin();
    assert.strictEqual(result.created, true);
    assert.strictEqual(result.username, "sysadmin");

    const admin = findUserByUsername("sysadmin");
    assert.ok(admin);
    const matches = await verifyPassword(customPassword, admin.passwordHash);
    assert.strictEqual(matches, true);

    delete process.env["ADMIN_USERNAME"];
    delete process.env["ADMIN_PASSWORD"];
  });

  it("respects INITIAL_ADMIN_USERNAME, INITIAL_ADMIN_EMAIL, and INITIAL_ADMIN_PASSWORD env variables", async () => {
    closeDatabase();
    openTestDb();

    process.env["INITIAL_ADMIN_USERNAME"] = "superadmin";
    process.env["INITIAL_ADMIN_EMAIL"] = "admin@example.com";
    process.env["INITIAL_ADMIN_PASSWORD"] = "SuperSecret123!";

    const result = await seedInitialAdmin();
    assert.strictEqual(result.created, true);
    assert.strictEqual(result.username, "superadmin");

    const admin = findUserByUsername("superadmin");
    assert.ok(admin);
    assert.strictEqual(admin.email, "admin@example.com");
    assert.strictEqual(await verifyPassword("SuperSecret123!", admin.passwordHash), true);

    delete process.env["INITIAL_ADMIN_USERNAME"];
    delete process.env["INITIAL_ADMIN_EMAIL"];
    delete process.env["INITIAL_ADMIN_PASSWORD"];
  });
});

// ---------------------------------------------------------------------------
// Centralized environment configuration
// ---------------------------------------------------------------------------

describe("authFoundation — centralized environment configuration", () => {
  it("provides JWT configuration defaults", () => {
    assert.ok(typeof JWT_EXPIRES_IN === "string" && JWT_EXPIRES_IN.length > 0);
    assert.strictEqual(typeof getJwtSecret(), "string");
  });

  it("getInitialAdminUsername defaults to 'admin' when unset", () => {
    delete process.env["INITIAL_ADMIN_USERNAME"];
    delete process.env["ADMIN_USERNAME"];
    assert.strictEqual(getInitialAdminUsername(), "admin");
  });

  it("getInitialAdminPassword returns empty string when unset", () => {
    delete process.env["INITIAL_ADMIN_PASSWORD"];
    delete process.env["ADMIN_PASSWORD"];
    assert.strictEqual(getInitialAdminPassword(), "");
  });
});

// ---------------------------------------------------------------------------
// certificates.issuer_user_id integration
// ---------------------------------------------------------------------------

describe("authFoundation — certificates.issuer_user_id integration", () => {
  let db: DatabaseSync;

  before(() => {
    db = openTestDb();
  });

  after(() => {
    closeDatabase();
  });

  it("persists certificate with issuer_user_id and returns it via listCertificates", async () => {
    const issuer = await createUser({
      username: "cert_issuer_1",
      password: "IssuerPass123!",
      role: "ISSUER",
    });

    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO certificates (
        certificate_id, original_filename, stored_filename, mime_type, file_size_bytes,
        sha256_hex, issuer_address, issuer_user_id, tx_hash, block_number,
        is_revoked, registered_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      "CERT-AUTH-001",
      "test.pdf",
      "test-stored.pdf",
      "application/pdf",
      1024,
      "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
      issuer.id,
      "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
      1,
      now,
      now,
      now
    );

    const { certificates } = listCertificates();
    const cert = certificates.find((c) => c.certificateId === "CERT-AUTH-001");
    assert.ok(cert);
    assert.strictEqual(cert.issuerUserId, issuer.id);
  });

  it("supports legacy certificates with NULL issuer_user_id", () => {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO certificates (
        certificate_id, original_filename, stored_filename, mime_type, file_size_bytes,
        sha256_hex, issuer_address, issuer_user_id, tx_hash, block_number,
        is_revoked, registered_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?, ?)
    `).run(
      "CERT-LEGACY-002",
      "legacy.pdf",
      "legacy-stored.pdf",
      "application/pdf",
      2048,
      "0xabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd",
      "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
      "0x1111111111111111111111111111111111111111111111111111111111111111",
      2,
      now,
      now,
      now
    );

    const { certificates } = listCertificates();
    const cert = certificates.find((c) => c.certificateId === "CERT-LEGACY-002");
    assert.ok(cert);
    assert.strictEqual(cert.issuerUserId, null);
  });

  it("sets issuer_user_id to NULL when referenced user is deleted (ON DELETE SET NULL)", async () => {
    const tempUser = await createUser({
      username: "temp_issuer",
      password: "TempPassword1!",
      role: "ISSUER",
    });

    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO certificates (
        certificate_id, original_filename, stored_filename, mime_type, file_size_bytes,
        sha256_hex, issuer_address, issuer_user_id, tx_hash, block_number,
        is_revoked, registered_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      "CERT-FK-TEST",
      "temp.pdf",
      "temp-stored.pdf",
      "application/pdf",
      512,
      "0x9999999999999999999999999999999999999999999999999999999999999999",
      "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
      tempUser.id,
      "0x2222222222222222222222222222222222222222222222222222222222222222",
      3,
      now,
      now,
      now
    );

    // Verify user ID is present before deletion
    let { certificates } = listCertificates();
    let cert = certificates.find((c) => c.certificateId === "CERT-FK-TEST");
    assert.strictEqual(cert?.issuerUserId, tempUser.id);

    // Delete the user
    db.prepare("DELETE FROM users WHERE id = ?").run(tempUser.id);

    // Verify ON DELETE SET NULL triggered
    certificates = listCertificates().certificates;
    cert = certificates.find((c) => c.certificateId === "CERT-FK-TEST");
    assert.strictEqual(cert?.issuerUserId, null);
  });
});

// ---------------------------------------------------------------------------
// verification_logs audit logging
// ---------------------------------------------------------------------------

describe("authFoundation — verification audit logging", () => {
  let db: DatabaseSync;

  before(() => {
    db = openTestDb();
  });

  after(() => {
    closeDatabase();
  });

  it("records verification audit log with requestedByUserId and requestIp", async () => {
    const verifier = await createUser({
      username: "audit_verifier",
      password: "VerifierPass1!",
      role: "VERIFIER",
    });

    recordVerificationLog({
      certificateId: "CERT-AUDIT-001",
      outcome: "VALID",
      submittedHash: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      requestedByUserId: verifier.id,
      requestIp: "192.168.1.100",
    });

    const logs = getVerificationLogs("CERT-AUDIT-001");
    assert.strictEqual(logs.length, 1);
    assert.strictEqual(logs[0]?.certificateId, "CERT-AUDIT-001");
    assert.strictEqual(logs[0]?.outcome, "VALID");
    assert.strictEqual(logs[0]?.requestedByUserId, verifier.id);
    assert.strictEqual(logs[0]?.requestIp, "192.168.1.100");
    assert.ok(typeof logs[0]?.createdAt === "string");
  });

  it("records verification audit log without authenticated user (NULL user)", () => {
    recordVerificationLog({
      certificateId: "CERT-AUDIT-ANON",
      outcome: "NOT_FOUND",
      submittedHash: "0x0000000000000000000000000000000000000000000000000000000000000000",
      requestedByUserId: null,
      requestIp: "10.0.0.1",
    });

    const logs = getVerificationLogs("CERT-AUDIT-ANON");
    assert.strictEqual(logs.length, 1);
    assert.strictEqual(logs[0]?.outcome, "NOT_FOUND");
    assert.strictEqual(logs[0]?.requestedByUserId, null);
    assert.strictEqual(logs[0]?.requestIp, "10.0.0.1");
  });

  it("supports all valid outcomes: VALID, TAMPERED, REVOKED, NOT_FOUND, ERROR", () => {
    const outcomes: Array<"VALID" | "TAMPERED" | "REVOKED" | "NOT_FOUND" | "ERROR"> = [
      "VALID",
      "TAMPERED",
      "REVOKED",
      "NOT_FOUND",
      "ERROR",
    ];

    for (const outcome of outcomes) {
      recordVerificationLog({
        certificateId: `CERT-OUTCOME-${outcome}`,
        outcome,
        submittedHash: "0x1111",
      });
      const logs = getVerificationLogs(`CERT-OUTCOME-${outcome}`);
      assert.strictEqual(logs.length, 1);
      assert.strictEqual(logs[0]?.outcome, outcome);
    }
  });

  it("enforces CHECK constraint on outcome column", () => {
    assert.throws(() => {
      db.prepare(`
        INSERT INTO verification_logs (certificate_id, outcome, submitted_hash)
        VALUES ('BAD-CERT', 'INVALID_OUTCOME', '0x1234')
      `).run();
    }, /CHECK constraint failed/i);
  });
});

