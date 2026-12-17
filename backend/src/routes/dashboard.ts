/**
 * routes/dashboard.ts
 *
 * Dashboard summary statistics endpoint.
 * Protected by authenticate (returns system or role-specific metrics).
 */

import { Router, Request, Response, NextFunction } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { getDashboardStats } from "../services/certificateService.js";

const router = Router();

router.use(authenticate);

/**
 * GET /api/dashboard/stats
 *
 * Provides real aggregated statistics across database and blockchain.
 */
router.get("/stats", async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const role = req.user?.role;
    const userId = req.user?.sub;
    const stats = await getDashboardStats(role, userId);
    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
