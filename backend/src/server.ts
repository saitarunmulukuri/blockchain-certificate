/**
 * server.ts
 *
 * Process entry point.
 *
 * Responsibilities:
 *  1. Load environment variables from .env (must be first)
 *  2. Create the Express application
 *  3. Bind to the configured port
 *  4. Handle startup errors and graceful shutdown
 *
 * This file is intentionally minimal.  All application logic lives in
 * app.ts and its imported modules, keeping server.ts easy to reason about.
 */

import "dotenv/config";

import http from "http";
import { createApp } from "./app.js";
import {
  PORT,
  BLOCKCHAIN_RPC_URL,
  BLOCKCHAIN_DEPLOYMENT_FILE,
  UPLOAD_DIRECTORY,
  DATABASE_FILE,
  getJwtSecret,
} from "./config/env.js";
import { initializeDatabase, closeDatabase } from "./database/db.js";
import { seedInitialAdmin, seedDevUsers } from "./services/auth/authService.js";
import { initializeBlockchainService } from "./services/blockchain/blockchainService.js";
import { ensureUploadDirectory } from "./services/storage/storageService.js";

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

const app = createApp();
const server = http.createServer(app);

async function startServer(): Promise<void> {
  // Validate required JWT environment configuration (Phase 2)
  if (!getJwtSecret()) {
    console.error(
      "[startup] FATAL: JWT_SECRET environment variable is required.\n" +
        "  Set JWT_SECRET in your .env file."
    );
    process.exit(1);
  }

  // 1. SQLite database

  try {
    initializeDatabase();
    console.log("[startup] SQLite database initialized.");
  } catch (err) {
    console.error("[startup] Database initialization failed:", err);
    process.exit(1);
  }

  // 2. Initial ADMIN bootstrap (Phase 1)
  try {
    await seedInitialAdmin();
  } catch (err) {
    console.error("[startup] Initial admin bootstrap failed:", err);
    process.exit(1);
  }

  // 2b. Development test accounts bootstrap (Development ONLY)
  if (process.env["NODE_ENV"] !== "production") {
    try {
      await seedDevUsers();
    } catch (err) {
      console.warn("[startup] Development seed failed:", err);
    }
  }

  // 3. Upload directory
  ensureUploadDirectory().catch((err) => {
    console.warn("[startup] Could not create upload directory:", err);
  });

  // 4. Blockchain service (non-fatal if node is not yet running)
  try {
    initializeBlockchainService();
  } catch (err) {
    console.warn(
      "[startup] Blockchain service could not initialize (is the Hardhat node running?):",
      err instanceof Error ? err.message : err
    );
    console.warn(
      "[startup] Server will start, but blockchain features will be unavailable until the node is running."
    );
  }

  server.listen(PORT, () => {
    console.log("=".repeat(60));
    console.log("  Certificate Verification Backend");
    console.log("  CNS Project 97 — Blockchain Approach");
    console.log("=".repeat(60));
    console.log(`  Server        : http://127.0.0.1:${PORT}`);
    console.log(`  Health check  : http://127.0.0.1:${PORT}/api/health`);
    console.log(`  Blockchain RPC: ${BLOCKCHAIN_RPC_URL}`);
    console.log(`  Deployment    : ${BLOCKCHAIN_DEPLOYMENT_FILE}`);
    console.log(`  Upload dir    : ${UPLOAD_DIRECTORY}`);
    console.log(`  Database      : ${DATABASE_FILE}`);
    console.log("=".repeat(60));
  });
}

startServer().catch((err) => {
  console.error("[startup] Fatal error starting server:", err);
  process.exit(1);
});


// ---------------------------------------------------------------------------
// Graceful Shutdown
// ---------------------------------------------------------------------------

function shutdown(signal: string): void {
  console.log(`\n[server] Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    console.log("[server] HTTP server closed.");
    closeDatabase();
    console.log("[server] Database connection closed.");
    process.exit(0);
  });

  // Force shutdown after 10 s if close() hangs
  setTimeout(() => {
    console.error("[server] Forced shutdown after timeout.");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// ---------------------------------------------------------------------------
// Unhandled Error Safety Net
// ---------------------------------------------------------------------------

process.on("unhandledRejection", (reason: unknown) => {
  console.error("[server] Unhandled Promise Rejection:", reason);
  process.exit(1);
});

process.on("uncaughtException", (error: Error) => {
  console.error("[server] Uncaught Exception:", error);
  process.exit(1);
});
