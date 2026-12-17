/**
 * auth.ts
 *
 * Application authentication and authorisation type definitions.
 *
 * Role model:
 * ─────────────────────────────────────────────────────────────────────
 * ADMIN    — Full system access: user management, certificate registration,
 *            revocation, verification, and audit log access.
 *
 * ISSUER   — Can register new certificates and revoke certificates they
 *            issued. Cannot manage other users.
 *
 * VERIFIER — Read-only role. Can query and verify certificates but cannot
 *            register or revoke anything.
 * ─────────────────────────────────────────────────────────────────────
 *
 * Security notes:
 * - Passwords are hashed with scrypt (Node.js native crypto.scrypt).
 * - The OWNER_PRIVATE_KEY is NEVER exposed to application users.
 * - All blockchain write operations are performed server-side by the
 *   backend acting as the blockchain custodian.
 */

// ---------------------------------------------------------------------------
// Role definitions
// ---------------------------------------------------------------------------

/** The three application roles. Stored as TEXT in SQLite. */
export type UserRole = "ADMIN" | "ISSUER" | "VERIFIER";

/** All valid role values as a runtime-accessible array. */
export const USER_ROLES: readonly UserRole[] = [
  "ADMIN",
  "ISSUER",
  "VERIFIER",
] as const;

/** Type guard to check whether an unknown value is a valid UserRole. */
export function isValidUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && USER_ROLES.includes(value as UserRole);
}

// ---------------------------------------------------------------------------
// User model
// ---------------------------------------------------------------------------

/**
 * Full user record as stored in the database (without the password hash).
 * Never include password_hash in API responses.
 */
export interface User {
  /** SQLite auto-increment primary key */
  id: number;

  /** Human-readable username. Unique, case-insensitive in practice. */
  username: string;

  /** User's email address (optional). */
  email: string | null;

  /** Application role governing which endpoints this user may access. */
  role: UserRole;

  /** Whether this account is permitted to log in. */
  isActive: boolean;

  /** ISO-8601 timestamp of account creation. */
  createdAt: string;

  /** ISO-8601 timestamp of the last profile update. */
  updatedAt: string;

  /** Total number of certificates registered by this user (optional). */
  certificateCount?: number;
}

/**
 * User record including the password hash.
 * Returned only within the authentication service — never sent to clients.
 */
export interface UserWithCredentials extends User {
  /** scrypt-derived key, stored as "N$r$p$salt$hash" (all hex/decimal). */
  passwordHash: string;
}


// ---------------------------------------------------------------------------
// Authentication input / output models
// ---------------------------------------------------------------------------

/** Input for creating a new user. */
export interface CreateUserInput {
  username: string;
  email?: string | null;
  password: string;
  role: UserRole;
}

/** Payload carried inside a signed JWT token. */
export interface AuthTokenPayload {
  sub: number;       // user.id
  username: string;
  role: UserRole;
  iat: number;       // issued-at unix epoch seconds
  exp: number;       // expiry unix epoch seconds
}

/** Input credentials supplied for login. */
export interface LoginRequest {
  username: string;
  password: string;
}

/** Safe authenticated user data returned on login (never contains credentials). */
export interface AuthenticatedUser {
  id: number;
  username: string;
  email: string | null;
  role: UserRole;
  isActive: boolean;
}

/** Response data payload returned on successful login. */
export interface LoginResponseData {
  token: string;
  user: AuthenticatedUser;
}


// ---------------------------------------------------------------------------
// Verification log model
// ---------------------------------------------------------------------------

/**
 * Outcome recorded in the verification_logs table after every
 * POST /api/certificates/verify request.
 */
export type VerificationLogOutcome =
  | "VALID"
  | "TAMPERED"
  | "REVOKED"
  | "NOT_FOUND"
  | "ERROR";

export interface VerificationLog {
  id: number;
  certificateId: string;
  outcome: VerificationLogOutcome;
  submittedHash: string;
  /** application user ID if the request was authenticated, NULL otherwise */
  requestedByUserId: number | null;
  requestIp: string | null;
  createdAt: string; // ISO-8601
  recipientName?: string | null;
  issuerUsername?: string | null;
  verificationMethod?: "BLOCKCHAIN" | "DATABASE";
}

// ---------------------------------------------------------------------------
// Activity and Admin Management models
// ---------------------------------------------------------------------------

export type ActivityType = "REGISTRATION" | "REVOCATION" | "VERIFICATION";

export interface ActivityItem {
  id: string;
  type: ActivityType;
  timestamp: string; // ISO-8601
  certificateId: string;
  description: string;
  outcome?: VerificationLogOutcome;
  user?: {
    id: number;
    username: string;
    role?: UserRole;
  } | null;
  txHash?: string;
  blockNumber?: number;
}

export interface AdminCreateUserInput {
  username: string;
  email?: string | null;
  password: string;
  role: "ISSUER" | "VERIFIER";
}

export interface UpdateUserStatusInput {
  userId: number;
  isActive: boolean;
}

