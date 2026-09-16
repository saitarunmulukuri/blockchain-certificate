/**
 * express.d.ts
 *
 * Express Request declaration merging.
 *
 * Augments the Express.Request interface to include the authenticated user
 * payload once JWT authentication middleware has verified the request.
 *
 * This file is automatically picked up by TypeScript because it lives under
 * src/, which is included in tsconfig.json ("include": ["src/**\/*"]).
 *
 * IMPORTANT:
 *  - Do NOT duplicate the payload structure here.
 *  - Use the existing AuthTokenPayload type from src/types/auth.ts.
 *  - req.user is optional: it is absent on public (unauthenticated) routes.
 */

import type { AuthTokenPayload } from "./auth.js";

declare global {
  namespace Express {
    interface Request {
      /**
       * Decoded JWT payload attached by the authenticate middleware.
       * Present only on routes protected by authenticate.
       * Absent on public routes (/api/health, POST /api/auth/login).
       */
      user?: AuthTokenPayload;
    }
  }
}

// Required to make this file a module (prevent global scope pollution in TS)
export {};
