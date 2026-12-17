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
import adminRouter from "./admin.js";
import activityRouter from "./activity.js";
import verificationLogsRouter from "./verificationLogs.js";
import dashboardRouter from "./dashboard.js";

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

/** POST/GET /api/certificates */
apiRouter.use("/certificates", unwrapRouter(certificatesRouter));

/** POST /api/auth/login */
apiRouter.use("/auth", unwrapRouter(authRouter));

/** GET/POST/PATCH /api/admin/users and /api/users */
apiRouter.use("/admin/users", unwrapRouter(adminRouter));
apiRouter.use("/users", unwrapRouter(adminRouter));

/** GET /api/activity */
apiRouter.use("/activity", unwrapRouter(activityRouter));

/** GET /api/verification-logs */
apiRouter.use("/verification-logs", unwrapRouter(verificationLogsRouter));

/** GET /api/dashboard/stats */
apiRouter.use("/dashboard", unwrapRouter(dashboardRouter));

export default apiRouter;



