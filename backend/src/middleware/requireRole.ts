/**
 * requireRole.ts
 *
 * Role-based access control (RBAC) middleware factory.
 *
 * Usage:
 *   router.get("/resource", authenticate, requireRole("ADMIN", "ISSUER"), handler);
 *
 * Behavior:
 *  1. If req.user is missing (authenticate not applied upstream) → 401 Unauthorized.
 *  2. If req.user.role is NOT in the allowed list → 403 Forbidden.
 *  3. If req.user.role IS in the allowed list → call next().
 *
 * 401 vs 403 semantics:
 *  - 401: The request lacks valid authentication credentials entirely.
 *  - 403: The requester is authenticated but lacks permission for this resource.
 *
 * Role definitions are imported from the existing auth type module.
 * No role strings are duplicated here.
 */

import { Request, Response, NextFunction } from "express";
import type { UserRole } from "../types/auth.js";

/**
 * Returns an Express middleware that enforces that the authenticated user
 * holds at least one of the specified roles.
 *
 * Must be used after the authenticate middleware.
 *
 * @param allowedRoles - One or more UserRole values that are permitted access.
 */
export function requireRole(
  ...allowedRoles: UserRole[]
): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, _res: Response, next: NextFunction): void => {
    // 1. Guard: authenticate middleware must have run first
    if (!req.user) {
      return next(
        Object.assign(
          new Error("Authentication required."),
          { status: 401 }
        )
      );
    }

    // 2. Check role membership
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        Object.assign(
          new Error(
            `Access denied. This operation requires one of the following roles: ${allowedRoles.join(", ")}.`
          ),
          { status: 403 }
        )
      );
    }

    // 3. Role is allowed — proceed
    next();
  };
}
