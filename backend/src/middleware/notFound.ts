/**
 * notFound.ts
 *
 * 404 catch-all middleware.
 *
 * Must be registered AFTER all routes but BEFORE the error handler so that
 * any request that did not match a defined route receives a clean 404 JSON
 * response rather than an HTML error page.
 */

import { Request, Response, NextFunction } from "express";

export function notFound(req: Request, _res: Response, next: NextFunction): void {
  const error = Object.assign(new Error(`Not Found: ${req.method} ${req.originalUrl}`), {
    status: 404,
  });
  next(error);
}
