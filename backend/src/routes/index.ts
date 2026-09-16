/**
 * routes/index.ts
 *
 * Central API router.
 *
 * All route modules are mounted here under their respective path prefixes.
 * app.ts imports this single router and mounts it at /api.
 *
 * Stage A:   /health         — implemented
 * Stage C:   /certificates   — POST registration implemented
 */

import { Router } from "express";
import healthRouter from "./health.js";
import certificatesRouter from "./certificates.js";
import authRouter from "./auth.js";

const apiRouter = Router();

function unwrapRouter(r: unknown): Router {
  let current: any = r;
  while (current && typeof current === "object" && "default" in current && typeof current.default !== "undefined") {
    current = current.default;
  }
  return current as Router;
}

/** GET /api/health */
apiRouter.use("/health", unwrapRouter(healthRouter));

/** POST /api/certificates */
apiRouter.use("/certificates", unwrapRouter(certificatesRouter));

/** POST /api/auth/login */
apiRouter.use("/auth", unwrapRouter(authRouter));

export default apiRouter;


