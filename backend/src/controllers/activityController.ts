/**
 * activityController.ts
 *
 * Controller for activity feeds and verification audit logs.
 * Enforces role-based data partitioning:
 *  - ADMIN: full system-wide visibility
 *  - ISSUER: authorized to see activity on own certificates and own verifications
 *  - VERIFIER: authorized to see own verification logs
 */

import { Request, Response, NextFunction } from "express";
import { getDb } from "../database/db.js";
import { ActivityItem, VerificationLog } from "../types/auth.js";

type SQLParam = string | number | null;

/**
 * GET /api/activity
 *
 * Chronological feed combining registrations, revocations, and verification logs.
 */
export async function getActivityHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const db = getDb();
    const role = req.user!.role;
    const userId = req.user!.sub;

    const limit = req.query.limit ? Math.min(Math.max(parseInt(String(req.query.limit), 10) || 50, 1), 100) : 50;
    const offset = req.query.offset ? Math.max(parseInt(String(req.query.offset), 10) || 0, 0) : 0;
    const typeFilter = typeof req.query.type === "string" ? req.query.type.toUpperCase() : null;

    const items: ActivityItem[] = [];

    // 1. Fetch Registrations
    if (!typeFilter || typeFilter === "REGISTRATION") {
      let regQuery = `
        SELECT c.id, c.certificate_id, c.tx_hash, c.block_number, c.registered_at,
               c.issuer_user_id, u.username as issuer_username
        FROM certificates c
        LEFT JOIN users u ON c.issuer_user_id = u.id
      `;
      const regParams: SQLParam[] = [];

      if (role === "ISSUER") {
        regQuery += " WHERE c.issuer_user_id = ?";
        regParams.push(userId);
      } else if (role === "VERIFIER") {
        // Verifiers do not issue certificates
        regQuery += " WHERE 1 = 0";
      }

      regQuery += " ORDER BY c.id DESC LIMIT 100";
      const regRows = db.prepare(regQuery).all(...regParams) as Record<string, unknown>[];

      for (const r of regRows) {
        items.push({
          id: `reg-${r.id}`,
          type: "REGISTRATION",
          timestamp: String(r.registered_at),
          certificateId: String(r.certificate_id),
          description: `Certificate '${r.certificate_id}' registered on blockchain`,
          txHash: String(r.tx_hash),
          blockNumber: Number(r.block_number),
          user: r.issuer_user_id
            ? {
                id: Number(r.issuer_user_id),
                username: String(r.issuer_username ?? "Issuer"),
                role: "ISSUER",
              }
            : null,
        });
      }
    }

    // 2. Fetch Revocations
    if (!typeFilter || typeFilter === "REVOCATION") {
      let revQuery = `
        SELECT c.id, c.certificate_id, c.tx_hash, c.block_number, c.revoked_at,
               c.issuer_user_id, u.username as issuer_username
        FROM certificates c
        LEFT JOIN users u ON c.issuer_user_id = u.id
        WHERE c.is_revoked = 1 AND c.revoked_at IS NOT NULL
      `;
      const revParams: SQLParam[] = [];

      if (role === "ISSUER") {
        revQuery += " AND c.issuer_user_id = ?";
        revParams.push(userId);
      } else if (role === "VERIFIER") {
        revQuery += " AND 1 = 0";
      }

      revQuery += " ORDER BY c.id DESC LIMIT 100";
      const revRows = db.prepare(revQuery).all(...revParams) as Record<string, unknown>[];

      for (const r of revRows) {
        items.push({
          id: `rev-${r.id}`,
          type: "REVOCATION",
          timestamp: String(r.revoked_at),
          certificateId: String(r.certificate_id),
          description: `Certificate '${r.certificate_id}' revoked on blockchain`,
          txHash: String(r.tx_hash),
          blockNumber: Number(r.block_number),
          user: r.issuer_user_id
            ? {
                id: Number(r.issuer_user_id),
                username: String(r.issuer_username ?? "Issuer"),
                role: "ISSUER",
              }
            : null,
        });
      }
    }

    // 3. Fetch Verifications
    if (!typeFilter || typeFilter === "VERIFICATION") {
      let verQuery = `
        SELECT v.id, v.certificate_id, v.outcome, v.submitted_hash, v.created_at,
               v.requested_by_user_id, u.username as verifier_username, u.role as verifier_role
        FROM verification_logs v
        LEFT JOIN users u ON v.requested_by_user_id = u.id
      `;
      const verParams: SQLParam[] = [];

      if (role === "VERIFIER") {
        verQuery += " WHERE v.requested_by_user_id = ?";
        verParams.push(userId);
      } else if (role === "ISSUER") {
        // Issuers see verifications on their certificates OR verifications they executed
        verQuery += `
          WHERE v.requested_by_user_id = ?
             OR v.certificate_id IN (SELECT certificate_id FROM certificates WHERE issuer_user_id = ?)
        `;
        verParams.push(userId, userId);
      }

      verQuery += " ORDER BY v.id DESC LIMIT 100";
      const verRows = db.prepare(verQuery).all(...verParams) as Record<string, unknown>[];

      for (const v of verRows) {
        items.push({
          id: `ver-${v.id}`,
          type: "VERIFICATION",
          timestamp: String(v.created_at),
          certificateId: String(v.certificate_id),
          description: `Verification check: ${v.outcome}`,
          outcome: v.outcome as import("../types/auth.js").VerificationLogOutcome,
          user: v.requested_by_user_id
            ? {
                id: Number(v.requested_by_user_id),
                username: String(v.verifier_username ?? "User"),
                role: v.verifier_role as import("../types/auth.js").UserRole | undefined,
              }
            : null,
        });
      }
    }

    // Sort combined activities by timestamp DESC
    items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const total = items.length;
    const paginated = items.slice(offset, offset + limit);

    res.status(200).json({
      success: true,
      data: {
        activity: paginated,
        total,
        limit,
        offset,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/verification-logs
 *
 * Verification logs table view with role-based filtering.
 */
export async function getVerificationLogsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const db = getDb();
    const role = req.user!.role;
    const userId = req.user!.sub;

    const limit = req.query.limit ? Math.min(Math.max(parseInt(String(req.query.limit), 10) || 50, 1), 100) : 50;
    const offset = req.query.offset ? Math.max(parseInt(String(req.query.offset), 10) || 0, 0) : 0;
    const certId = typeof req.query.certificateId === "string" ? req.query.certificateId.trim() : null;

    const whereClauses: string[] = [];
    const params: SQLParam[] = [];

    if (role === "VERIFIER" || role === "ISSUER") {
      whereClauses.push("v.requested_by_user_id = ?");
      params.push(userId);
    }

    if (certId) {
      whereClauses.push("v.certificate_id = ?");
      params.push(certId);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const countSql = `SELECT COUNT(*) as count FROM verification_logs v ${whereSql}`;
    const countRow = db.prepare(countSql).get(...params) as { count: number };
    const total = countRow?.count ?? 0;

    const querySql = `
      SELECT v.id, v.certificate_id, v.outcome, v.submitted_hash,
             v.requested_by_user_id, v.request_ip, v.created_at, v.verification_method,
             u.username as requested_by_username,
             c.recipient_name,
             iu.username as issuer_username
      FROM verification_logs v
      LEFT JOIN users u ON v.requested_by_user_id = u.id
      LEFT JOIN certificates c ON v.certificate_id = c.certificate_id
      LEFT JOIN users iu ON c.issuer_user_id = iu.id
      ${whereSql}
      ORDER BY v.id DESC
      LIMIT ? OFFSET ?
    `;
    params.push(limit, offset);

    const rows = db.prepare(querySql).all(...params) as Record<string, unknown>[];

    const logs: VerificationLog[] = rows.map((r) => ({
      id: Number(r.id),
      certificateId: String(r.certificate_id),
      outcome: String(r.outcome) as import("../types/auth.js").VerificationLogOutcome,
      submittedHash: String(r.submitted_hash),
      requestedByUserId: r.requested_by_user_id != null ? Number(r.requested_by_user_id) : null,
      requestIp: r.request_ip != null ? String(r.request_ip) : null,
      createdAt: String(r.created_at),
      recipientName: r.recipient_name != null ? String(r.recipient_name) : null,
      issuerUsername: r.issuer_username != null ? String(r.issuer_username) : null,
      verificationMethod: (r.verification_method as "BLOCKCHAIN" | "DATABASE") || "BLOCKCHAIN",
    }));

    res.status(200).json({
      success: true,
      data: {
        logs,
        total,
        limit,
        offset,
      },
    });
  } catch (err) {
    next(err);
  }
}
