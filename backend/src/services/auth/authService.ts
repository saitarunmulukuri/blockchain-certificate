/**
 * authService.ts
 *
 * Application authentication service.
 *
 * Responsibilities (Phase 1 — Foundation):
 * ─────────────────────────────────────────────────────────────────────
 * - createUser()       : Insert a new user record with hashed password.
 * - findUserByUsername(): Look up a user by username (for login).
 * - seedInitialAdmin() : Idempotent bootstrap of the first ADMIN account.
 * ─────────────────────────────────────────────────────────────────────
 *
 * Phase 2 (not implemented here) will add:
 * - login() → JWT issuance
 * - Route-level middleware for RBAC enforcement
 * ─────────────────────────────────────────────────────────────────────
 *
 * Security invariants:
 * - Passwords are never stored in plaintext.
 * - password_hash is never returned from public-facing functions.
 * - The OWNER_PRIVATE_KEY is unrelated to application users and is
 *   never referenced here.
 */

import { getDb } from "../../database/db.js";
import { hashPassword, verifyPassword } from "./passwordService.js";
import { signToken } from "./jwtService.js";
import {
  getInitialAdminUsername,
  getInitialAdminEmail,
  getInitialAdminPassword,
  IS_PRODUCTION,
} from "../../config/env.js";
import type {
  User,
  UserWithCredentials,
  UserRole,
  CreateUserInput,
  LoginRequest,
  LoginResponseData,
} from "../../types/auth.js";


// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Map a raw SQLite row to a {@link User} (no password_hash). */
function rowToUser(row: Record<string, unknown>): User {
  return {
    id: Number(row["id"]),
    username: String(row["username"]),
    email: row["email"] != null ? String(row["email"]) : null,
    role: String(row["role"]) as UserRole,
    isActive: Boolean(row["is_active"]),
    createdAt: String(row["created_at"]),
    updatedAt: String(row["updated_at"]),
    certificateCount:
      row["certificate_count"] != null
        ? Number(row["certificate_count"])
        : 0,
  };
}

/** Map a raw SQLite row to a {@link UserWithCredentials}. */
function rowToUserWithCredentials(
  row: Record<string, unknown>
): UserWithCredentials {
  return {
    ...rowToUser(row),
    passwordHash: String(row["password_hash"]),
  };
}


// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Create a new application user.
 *
 * @param input - User creation parameters (username, email, password, role)
 * @returns The created {@link User} record (without password_hash)
 * @throws AppError (status 409) if the username already exists
 * @throws AppError (status 400) if the password fails strength validation
 */
export async function createUser(input: CreateUserInput): Promise<User> {
  const { username, email = null, password, role } = input;

  const passwordHash = await hashPassword(password);
  const db = getDb();

  try {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (username, email, password_hash, role, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `).run(username.trim(), email?.trim() ?? null, passwordHash, role, now, now);
  } catch (err: unknown) {
    const msg = String((err as Error).message ?? "");
    if (/UNIQUE constraint failed: users\.email/i.test(msg) || (/UNIQUE constraint failed/i.test(msg) && msg.includes("email"))) {
      throw Object.assign(
        new Error(`Email '${email}' is already registered.`),
        { status: 409 }
      );
    }
    if (/UNIQUE constraint failed/i.test(msg)) {
      throw Object.assign(
        new Error(`Username '${username}' is already taken.`),
        { status: 409 }
      );
    }
    throw err;
  }

  const user = findUserByUsername(username);
  if (!user) {
    throw new Error("User was inserted but could not be retrieved.");
  }
  return rowToUser(
    db
      .prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE")
      .get(username.trim()) as Record<string, unknown>
  );
}

/**
 * Find a user by their username (case-insensitive).
 *
 * Returns the user record *including* the password_hash so the caller
 * can perform credential verification.  Never pass this object to API
 * responses — use the stripped {@link User} type instead.
 *
 * @returns UserWithCredentials if found, null otherwise
 */
export function findUserByUsername(
  username: string
): UserWithCredentials | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE")
    .get(username.trim()) as Record<string, unknown> | undefined;

  return row ? rowToUserWithCredentials(row) : null;
}

/**
 * Find a user by their numeric database ID.
 * Returns stripped User (no password_hash).
 */
export function findUserById(id: number): User | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;

  return row ? rowToUser(row) : null;
}

/**
 * List all application users.
 * Returns stripped User records (no password_hash).
 */
export function listUsers(): User[] {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT 
        u.id,
        u.username,
        u.email,
        u.role,
        u.is_active,
        u.created_at,
        u.updated_at,
        COUNT(c.id) as certificate_count
      FROM users u
      LEFT JOIN certificates c ON c.issuer_user_id = u.id
      GROUP BY u.id
      ORDER BY u.id ASC
    `)
    .all() as Record<string, unknown>[];
  return rows.map(rowToUser);
}

/**
 * Update active/inactive status of an application user.
 *
 * Guards:
 *  - Target user must exist (404).
 *  - An admin cannot deactivate their own account (400).
 *  - Cannot deactivate the last remaining active ADMIN (400).
 *
 * @param id - Target user's database ID
 * @param isActive - Target status (true = active, false = inactive)
 * @param requestingAdminId - ID of the admin performing the change
 * @returns Updated stripped User record
 */
export async function updateUserStatus(
  id: number,
  isActive: boolean,
  requestingAdminId: number
): Promise<User> {
  const db = getDb();

  const targetUser = findUserById(id);
  if (!targetUser) {
    throw Object.assign(new Error(`User with ID ${id} not found.`), {
      status: 404,
    });
  }

  // Prevent self-deactivation
  if (id === requestingAdminId && !isActive) {
    throw Object.assign(
      new Error("Administrators cannot deactivate their own account."),
      { status: 400 }
    );
  }

  // Prevent deactivating the last active ADMIN
  if (targetUser.role === "ADMIN" && !isActive) {
    const adminCountRow = db
      .prepare(
        "SELECT COUNT(*) as count FROM users WHERE role = 'ADMIN' AND is_active = 1"
      )
      .get() as { count: number } | undefined;
    const activeAdminCount = adminCountRow?.count ?? 0;

    if (activeAdminCount <= 1) {
      throw Object.assign(
        new Error("Cannot deactivate the only active administrator account."),
        { status: 400 }
      );
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    "UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?"
  ).run(isActive ? 1 : 0, now, id);

  const updated = findUserById(id);
  if (!updated) {
    throw new Error("User status was updated but user could not be retrieved.");
  }
  return updated;
}


/**
 * Authenticate a user by username and password, issuing a signed JWT on success.
 *
 * Security invariants:
 *  - Generic authentication failure (HTTP 401) for missing user, inactive account,
 *    or password mismatch to prevent username enumeration and account status discovery.
 *  - Password verified via native crypto scrypt (constant-time compare).
 *  - Password hash is never included in the returned object.
 *
 * @param input - Login credentials (username, password)
 * @returns Object containing signed JWT token and safe AuthenticatedUser information
 * @throws AppError (status 400) if username or password is not provided
 * @throws AppError (status 401) if authentication fails for any reason
 */
export async function login(input: LoginRequest): Promise<LoginResponseData> {
  const { username, password } = input;

  if (
    !username ||
    typeof username !== "string" ||
    username.trim().length === 0 ||
    !password ||
    typeof password !== "string" ||
    password.length === 0
  ) {
    throw Object.assign(new Error("Username and password are required."), {
      status: 400,
    });
  }

  const user = findUserByUsername(username);

  // If user does not exist or account is deactivated:
  // Return generic authentication failure (do NOT reveal user existence or active state)
  if (!user || !user.isActive) {
    throw Object.assign(new Error("Invalid username or password."), {
      status: 401,
    });
  }

  // Verify password using native scrypt
  const isValid = await verifyPassword(password, user.passwordHash);
  if (!isValid) {
    throw Object.assign(new Error("Invalid username or password."), {
      status: 401,
    });
  }

  // Issue HS256 JWT
  const token = signToken({
    sub: user.id,
    username: user.username,
    role: user.role,
  });

  return {
    token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    },
  };
}


// ---------------------------------------------------------------------------
// Initial admin bootstrap
// ---------------------------------------------------------------------------

/**
 * Seed the initial ADMIN account.
 *
 * This function is idempotent: it does nothing if an ADMIN already exists.
 *
 * Admin credentials are resolved from environment variables in this order:
 *   1. ADMIN_USERNAME  (default: "admin")
 *   2. ADMIN_EMAIL     (default: null)
 *   3. ADMIN_PASSWORD  (if set, used directly)
 *      Otherwise, a cryptographically random 16-character password is
 *      generated and printed to stdout ONCE so the operator can record it.
 *
 * Logging:
 *   - Prints a one-time notice to stdout when a new admin is created.
 *   - Prints the temporary password ONLY when it was auto-generated.
 *   - If an admin already exists, prints a single info line and returns.
 *
 * @returns A summary of what was done: { created: boolean; username: string }
 */
export async function seedInitialAdmin(): Promise<{
  created: boolean;
  username: string;
}> {
  const db = getDb();

  // Check whether any ADMIN already exists
  const existing = db
    .prepare("SELECT id, username FROM users WHERE role = 'ADMIN' LIMIT 1")
    .get() as { id: number; username: string } | undefined;

  if (existing) {
    console.info(
      `[authService] Admin account already exists: '${existing.username}' (id=${existing.id}). Skipping bootstrap.`
    );
    return { created: false, username: existing.username };
  }

  // Resolve credentials from central configuration
  const username = getInitialAdminUsername();
  const email = getInitialAdminEmail();

  let password = getInitialAdminPassword();
  let passwordWasGenerated = false;

  if (!password || password.length < 8) {
    // Generate a secure random password: 16 chars, URL-safe base64
    const { randomBytes } = await import("node:crypto");
    password = randomBytes(12).toString("base64url");
    passwordWasGenerated = true;
  }

  await createUser({ username, email, password, role: "ADMIN" });

  console.info("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.info("[authService] Initial admin account created.");
  console.info(`  Username : ${username}`);
  if (email) console.info(`  Email    : ${email}`);
  if (passwordWasGenerated) {
    console.info(`  Password : ${password}  ← CHANGE THIS IMMEDIATELY`);
  } else {
    console.info("  Password : (set via INITIAL_ADMIN_PASSWORD configuration)");
  }
  console.info("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");


  return { created: true, username };
}

// ---------------------------------------------------------------------------
// Development test accounts bootstrap (Local development ONLY)
// ---------------------------------------------------------------------------

/**
 * Deterministic local development credentials for ISSUER and VERIFIER accounts.
 *
 * NOTE: These accounts are for LOCAL DEVELOPMENT ONLY.
 * Never used or created in production.
 */
export const DEV_TEST_USERS = [
  {
    username: "dev-issuer",
    email: "issuer@certverify.local",
    password: "DevIssuer@2024!",
    role: "ISSUER" as const,
  },
  {
    username: "dev-verifier",
    email: "verifier@certverify.local",
    password: "DevVerifier@2024!",
    role: "VERIFIER" as const,
  },
] as const;

/**
 * Seed deterministic test accounts for local role testing (ISSUER, VERIFIER).
 *
 * Safety Invariants:
 *  - STRICTLY disabled in production (returns immediately if IS_PRODUCTION is true or NODE_ENV === 'production').
 *  - Completely idempotent: checks if user already exists before inserting.
 *  - Never modifies or duplicates the existing ADMIN account.
 *
 * @returns Summary of accounts created or skipped.
 */
export async function seedDevUsers(): Promise<{
  created: string[];
  skipped: string[];
}> {
  if (IS_PRODUCTION || process.env["NODE_ENV"] === "production") {
    return { created: [], skipped: [] };
  }

  const db = getDb();
  const created: string[] = [];
  const skipped: string[] = [];

  for (const account of DEV_TEST_USERS) {
    const existing = db
      .prepare("SELECT id, username FROM users WHERE username = ? COLLATE NOCASE")
      .get(account.username) as { id: number; username: string } | undefined;

    if (existing) {
      skipped.push(account.username);
    } else {
      await createUser({
        username: account.username,
        email: account.email,
        password: account.password,
        role: account.role,
      });
      created.push(account.username);
    }
  }

  if (created.length > 0) {
    console.info(
      `[authService] Development test accounts seeded: ${created.join(", ")}`
    );
  }

  return { created, skipped };
}

