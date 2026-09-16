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
export const OWNER_PRIVATE_KEY: string =
  process.env["OWNER_PRIVATE_KEY"] ?? "";
