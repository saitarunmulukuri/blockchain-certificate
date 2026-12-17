/**
 * seed-dev-users.ts
 *
 * Standalone development seeding script.
 * Seeds deterministic test accounts for ADMIN, ISSUER, and VERIFIER roles
 * for local development and testing.
 *
 * Safety Invariant:
 *  - Refuses to execute if NODE_ENV === 'production'.
 *  - Idempotent: safe to run multiple times without duplicating accounts.
 *
 * Run with:
 *   npm run seed:dev
 */

import "dotenv/config";
import { initializeDatabase, closeDatabase } from "../src/database/db.js";
import { seedInitialAdmin, seedDevUsers, DEV_TEST_USERS } from "../src/services/auth/authService.js";
import { IS_PRODUCTION, getInitialAdminUsername, getInitialAdminPassword } from "../src/config/env.js";

async function main() {
  if (IS_PRODUCTION || process.env["NODE_ENV"] === "production") {
    console.error("[seed:dev] ERROR: Development seed script cannot run in production mode.");
    process.exit(1);
  }

  console.log("============================================================");
  console.log("  CertVerify — Local Development User Seeding");
  console.log("============================================================");

  initializeDatabase();

  // 1. Ensure Admin exists
  const adminResult = await seedInitialAdmin();
  if (adminResult.created) {
    console.log(`[seed:dev] Admin account created: ${adminResult.username}`);
  } else {
    console.log(`[seed:dev] Admin account already present: ${adminResult.username}`);
  }

  // 2. Seed Issuer and Verifier
  const devResult = await seedDevUsers();
  if (devResult.created.length > 0) {
    console.log(`[seed:dev] Created development accounts: ${devResult.created.join(", ")}`);
  }
  if (devResult.skipped.length > 0) {
    console.log(`[seed:dev] Existing development accounts: ${devResult.skipped.join(", ")}`);
  }

  console.log("------------------------------------------------------------");
  console.log("Available Development Credentials:");
  console.log(`  ADMIN    : ${getInitialAdminUsername()} / ${getInitialAdminPassword() || "(from env / generated)"}`);
  for (const user of DEV_TEST_USERS) {
    console.log(`  ${user.role.padEnd(8)}: ${user.username} / ${user.password}`);
  }
  console.log("============================================================");

  closeDatabase();
}

main().catch((err) => {
  console.error("[seed:dev] Fatal seeding error:", err);
  process.exit(1);
});
