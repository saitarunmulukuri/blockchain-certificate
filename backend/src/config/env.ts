/**
 * env.ts
 *
 * Centralised environment configuration.
 *
 * All environment variables used anywhere in the backend are declared here.
 * This module is the single source of truth for configuration; every other
 * module imports from here rather than reading process.env directly.
 *
 * dotenv is loaded once at application start in server.ts.
 */

import path from "path";

/** Current runtime environment (e.g. 'development', 'test', 'production'). */
export const NODE_ENV: string = process.env["NODE_ENV"] ?? "development";

/** True if running in production mode. */
export const IS_PRODUCTION: boolean = NODE_ENV === "production";

/** Port the Express server listens on. */
export const PORT: number = parseInt(process.env["PORT"] ?? "3001", 10);

/**
 * JSON-RPC URL of the running local Hardhat node.
 * Start the node with:  cd blockchain && npx hardhat node
 */
export const BLOCKCHAIN_RPC_URL: string =
  process.env["BLOCKCHAIN_RPC_URL"] ?? "http://127.0.0.1:8545";

/**
 * Absolute path to the deployment artifact produced by
 * blockchain/scripts/deploy.ts.  Defaults to the sibling blockchain/
 * directory relative to this backend/ directory.
 */
export const BLOCKCHAIN_DEPLOYMENT_FILE: string = path.resolve(
  process.env["BLOCKCHAIN_DEPLOYMENT_FILE"] ??
    path.join(process.cwd(), "../blockchain/deployments/localhost.json")
);

/**
 * Absolute path to the directory where uploaded certificate files are stored.
 */
export const UPLOAD_DIRECTORY: string = path.resolve(
  process.env["UPLOAD_DIRECTORY"] ??
    path.join(process.cwd(), "uploads/certificates")
);

/**
 * Absolute path to the SQLite database file.
 */
export const DATABASE_FILE: string = path.resolve(
  process.env["DATABASE_FILE"] ??
    path.join(process.cwd(), "data/certificates.db")
);

/**
 * Private key of the CertificateRegistry contract owner.
 *
 * Required for write operations: registerCertificate, revokeCertificate.
 * For local Hardhat development, use the private key of Account #0
 * (the deployer, who becomes the owner).
 *
 * NEVER hard-code a real private key here.
 * NEVER log this value.
 * NEVER expose it in API responses.
 *
 * Set this in your local .env file (NOT .env.example).
 */
export function getOwnerPrivateKey(): string {
  return process.env["OWNER_PRIVATE_KEY"] ?? "";
}

export const OWNER_PRIVATE_KEY: string =
  process.env["OWNER_PRIVATE_KEY"] ?? "";

// --- Authentication (Phase 1) -----------------------------------------

/**
 * JWT secret used to sign and verify authentication tokens.
 *
 * In production, must be a cryptographically random string (min 32 bytes).
 * For security, never commit or hardcode real secrets.
 */
export function getJwtSecret(): string {
  return process.env["JWT_SECRET"] ?? "";
}

export const JWT_SECRET: string = process.env["JWT_SECRET"] ?? "";

/**
 * JWT token expiration window (e.g. '24h', '7d').
 */
export const JWT_EXPIRES_IN: string = process.env["JWT_EXPIRES_IN"] ?? "24h";

/**
 * Initial bootstrap credentials for the system ADMIN account.
 * Dynamic getters ensure test suites and runtime overrides are always respected.
 */
export function getInitialAdminUsername(): string {
  return (
    process.env["INITIAL_ADMIN_USERNAME"] ??
    process.env["ADMIN_USERNAME"] ??
    "admin"
  ).trim() || "admin";
}

export function getInitialAdminEmail(): string | null {
  const email =
    process.env["INITIAL_ADMIN_EMAIL"] ?? process.env["ADMIN_EMAIL"];
  return email ? email.trim() : null;
}

export function getInitialAdminPassword(): string {
  return (
    process.env["INITIAL_ADMIN_PASSWORD"] ??
    process.env["ADMIN_PASSWORD"] ??
    ""
  );
}

export const INITIAL_ADMIN_USERNAME: string = getInitialAdminUsername();
export const INITIAL_ADMIN_EMAIL: string | null = getInitialAdminEmail();
export const INITIAL_ADMIN_PASSWORD: string = getInitialAdminPassword();
