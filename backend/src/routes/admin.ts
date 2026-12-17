/**
 * routes/admin.ts
 *
 * Administrative routes for user & issuer management.
 * All endpoints are strictly protected by authenticate + requireRole("ADMIN").
 */

import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { requireRole } from "../middleware/requireRole.js";
import {
  getUsersHandler,
  postUserHandler,
  patchUserStatusHandler,
} from "../controllers/adminController.js";

const router = Router();

// Apply authentication and ADMIN role check to all routes in this router
router.use(authenticate);
router.use(requireRole("ADMIN"));

/** GET /api/admin/users — List all users */
router.get("/", getUsersHandler);

/** POST /api/admin/users — Create an ISSUER or VERIFIER user */
router.post("/", postUserHandler);

/** PATCH /api/admin/users/:id/status — Activate/deactivate user */
router.patch("/:id/status", patchUserStatusHandler);

export default router;
