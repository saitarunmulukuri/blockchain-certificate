/**
 * routes/activity.ts
 *
 * Feed of recent certificate operations (registrations, revocations, and verifications).
 * Protected by authenticate (role-based visibility handled in controller).
 */

import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { getActivityHandler } from "../controllers/activityController.js";

const router = Router();

router.use(authenticate);
router.get("/", getActivityHandler);

export default router;
