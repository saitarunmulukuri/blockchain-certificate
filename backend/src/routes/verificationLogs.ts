/**
 * routes/verificationLogs.ts
 *
 * Dedicated endpoint for querying verification audit records.
 * Protected by authenticate (role-based scoping enforced in controller).
 */

import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { getVerificationLogsHandler } from "../controllers/activityController.js";

const router = Router();

router.use(authenticate);
router.get("/", getVerificationLogsHandler);

export default router;
