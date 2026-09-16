/**
 * authenticate.ts
 *
 * JWT Bearer token authentication middleware.
 *
 * Responsibilities:
 *  1. Extract the Bearer token from the Authorization header.
 *  2. Reject requests with missing, malformed, or unsupported auth schemes.
 *  3. Verify the token using the existing verifyToken() from jwtService.ts.
 *  4. Attach the decoded payload to req.user.
 *  5. Propagate auth failures as HTTP 401 errors through the central
 *     error handler (via next(err)).
 *
 * This middleware does NOT handle role authorization —
 * that is the responsibility of requireRole.ts.
 *
 * Security invariants:
 *  - Never logs the full token value.
 *  - Does not expose JWT internal error codes to the HTTP response.
 *  - All error paths produce a generic 401 message.
 */

import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../services/auth/jwtService.js";

/**
 * Express middleware that enforces JWT Bearer authentication.
 *
 * On success: attaches the decoded AuthTokenPayload to req.user and calls next().
 * On failure: passes an Error with status 401 to next() for the central error handler.
 */
export function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  // 1. Require the Authorization header
  if (!authHeader || authHeader.trim().length === 0) {
    return next(
      Object.assign(
        new Error("Authentication required. Provide a Bearer token in the Authorization header."),
        { status: 401 }
      )
    );
  }

  // 2. Enforce "Bearer <token>" format exactly.
  //    Reject Basic, Token, and any other scheme.
  if (!authHeader.startsWith("Bearer ")) {
    return next(
      Object.assign(
        new Error("Invalid authentication scheme. Use: Authorization: Bearer <token>"),
        { status: 401 }
      )
    );
  }

  // 3. Extract the token string (everything after "Bearer ")
  const token = authHeader.slice("Bearer ".length).trim();

  if (!token) {
    return next(
      Object.assign(
        new Error("Bearer token is missing after the 'Bearer' keyword."),
        { status: 401 }
      )
    );
  }

  // 4. Verify using the existing JWT service (signature, expiry, claims, algorithm)
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    // Do not expose specific JWT error codes or internal details.
    // verifyToken already includes descriptive developer-facing messages
    // but we normalize to a generic response here.
    return next(
      Object.assign(
        new Error("Invalid or expired authentication token."),
        { status: 401 }
      )
    );
  }

  // 5. Attach verified payload to request
  req.user = payload;

  // 6. Continue to next handler
  next();
}
