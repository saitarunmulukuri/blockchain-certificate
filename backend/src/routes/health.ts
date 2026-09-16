/**
 * health.ts
 *
 * Health check route: GET /api/health
 *
 * Returns a structured JSON response confirming the backend is running.
 * This endpoint is intentionally lightweight — it performs no I/O so that
 * load balancers and development tooling can poll it cheaply.
 *
 * Future stages will extend this to include blockchain node connectivity
 * status and database availability.
 */

import { Router, Request, Response } from "express";

const router = Router();

router.get("/", (_req: Request, res: Response): void => {
  res.status(200).json({
    success: true,
    service: "Certificate Verification Backend",
    version: "1.0.0",
    status: "running",
    timestamp: new Date().toISOString(),
    description:
      "CNS Project 97 — Blockchain-Based Certificate Verification API",
    endpoints: {
      health: "GET /api/health",
      // Planned endpoints (not yet implemented):
      // certificates: "POST /api/certificates/issue",
      // verify:       "POST /api/certificates/verify",
      // revoke:       "POST /api/certificates/revoke",
      // list:         "GET  /api/certificates",
    },
  });
});

export default router;
