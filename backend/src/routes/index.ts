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

const apiRouter = Router();

/** GET /api/health */
apiRouter.use("/health", healthRouter);

/** POST /api/certificates */
apiRouter.use("/certificates", certificatesRouter);

export default apiRouter;
