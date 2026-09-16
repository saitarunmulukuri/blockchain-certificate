/**
 * errorHandler.ts
 *
 * Centralised Express error-handling middleware.
 *
 * Must be registered LAST in app.ts (after all routes) so that errors
 * thrown or passed via next(err) from any route handler are caught here.
 *
 * Provides:
 *  - Consistent JSON error response shape across all endpoints
 *  - HTTP status code propagation (defaults to 500)
 *  - Stack trace exposure limited to development environment
 */

import { Request, Response, NextFunction } from "express";

/** Shape returned by every error response from this API. */
export interface ApiErrorResponse {
  success: false;
  error: {
    message: string;
    status: number;
    /** Only present when NODE_ENV !== 'production' */
    stack?: string;
  };
}

/**
 * Express error-handling middleware.
 *
 * The four-parameter signature is required by Express to recognise this as
 * an error handler.  The unused `_next` parameter is intentional.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(
  err: Error & { status?: number; statusCode?: number },
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const status = err.status ?? err.statusCode ?? 500;
  const message = err.message || "Internal Server Error";

  const body: ApiErrorResponse = {
    success: false,
    error: {
      message,
      status,
      ...(process.env["NODE_ENV"] !== "production" && { stack: err.stack }),
    },
  };

  res.status(status).json(body);
}
