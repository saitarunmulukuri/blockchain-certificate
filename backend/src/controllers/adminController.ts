/**
 * adminController.ts
 *
 * Controller for administrative user management operations.
 * Protected by authenticate + requireRole("ADMIN").
 */

import { Request, Response, NextFunction } from "express";
import {
  listUsers,
  createUser,
  updateUserStatus,
} from "../services/auth/authService.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,64}$/;

/**
 * GET /api/admin/users
 *
 * List all users registered in the system.
 */
export async function getUsersHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const users = listUsers();
    res.status(200).json({
      success: true,
      data: {
        users,
        total: users.length,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/users
 *
 * Create a new ISSUER or VERIFIER user.
 * ADMIN accounts cannot be created via this endpoint.
 */
export async function postUserHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { username, email, password, role } = req.body as {
      username?: unknown;
      email?: unknown;
      password?: unknown;
      role?: unknown;
    };

    // 1. Validate username
    if (typeof username !== "string" || !USERNAME_REGEX.test(username.trim())) {
      res.status(400).json({
        success: false,
        error: {
          message:
            "Username must be 3-64 characters and contain only letters, numbers, underscores, or hyphens.",
          status: 400,
        },
      });
      return;
    }

    // 2. Validate email if provided
    let cleanEmail: string | null = null;
    if (email !== undefined && email !== null && email !== "") {
      if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
        res.status(400).json({
          success: false,
          error: {
            message: "Invalid email address format.",
            status: 400,
          },
        });
        return;
      }
      cleanEmail = email.trim();
    }

    // 3. Validate password
    if (typeof password !== "string" || password.length < 8) {
      res.status(400).json({
        success: false,
        error: {
          message: "Password must be at least 8 characters in length.",
          status: 400,
        },
      });
      return;
    }

    // 4. Validate role — strictly ISSUER or VERIFIER
    if (role !== "ISSUER" && role !== "VERIFIER") {
      res.status(400).json({
        success: false,
        error: {
          message: "Role must be either 'ISSUER' or 'VERIFIER'.",
          status: 400,
        },
      });
      return;
    }

    const user = await createUser({
      username: username.trim(),
      email: cleanEmail,
      password,
      role,
    });

    res.status(201).json({
      success: true,
      message: `User '${user.username}' created successfully with role '${user.role}'.`,
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/admin/users/:id/status
 *
 * Update active/inactive state of a user account.
 */
export async function patchUserStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawId = req.params.id;
    const userId = parseInt(rawId, 10);
    if (isNaN(userId) || userId <= 0) {
      res.status(400).json({
        success: false,
        error: {
          message: "Invalid user ID.",
          status: 400,
        },
      });
      return;
    }

    const { isActive } = req.body as { isActive?: unknown };
    if (typeof isActive !== "boolean") {
      res.status(400).json({
        success: false,
        error: {
          message: "Field 'isActive' must be a boolean (true or false).",
          status: 400,
        },
      });
      return;
    }

    const requestingAdminId = req.user!.sub;
    const updatedUser = await updateUserStatus(userId, isActive, requestingAdminId);

    res.status(200).json({
      success: true,
      message: `User '${updatedUser.username}' is now ${isActive ? "active" : "inactive"}.`,
      data: { user: updatedUser },
    });
  } catch (err) {
    next(err);
  }
}
