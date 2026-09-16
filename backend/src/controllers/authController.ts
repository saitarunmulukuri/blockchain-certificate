/**
 * authController.ts
 *
 * Thin HTTP adapter for authentication endpoints.
 *
 * Responsibilities:
 *  - Extract credentials from HTTP request body
 *  - Delegate authentication to authService.login()
 *  - Map successful authentication to HTTP 200 JSON response
 *  - Propagate errors to centralised Express error handler
 */

import { Request, Response, NextFunction } from "express";
import { login } from "../services/auth/authService.js";

/**
 * Handle POST /api/auth/login
 *
 * Request body (JSON):
 *   { "username": "...", "password": "..." }
 *
 * Responds:
 *   200 OK           — successful authentication, returns signed JWT & user details
 *   400 Bad Request  — missing username or password
 *   401 Unauthorized — generic authentication failure
 */
export async function loginHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { username, password } = (req.body ?? {}) as {
      username?: unknown;
      password?: unknown;
    };

    const result = await login({
      username: typeof username === "string" ? username : "",
      password: typeof password === "string" ? password : "",
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
