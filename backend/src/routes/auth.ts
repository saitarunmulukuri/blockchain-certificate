/**
 * routes/auth.ts
 *
 * Authentication route definitions.
 *
 * Routes:
 *  POST /api/auth/login — authenticate credentials and issue JWT
 */

import { Router } from "express";
import { loginHandler } from "../controllers/authController.js";

const authRouter = Router();

/**
 * POST /api/auth/login
 * Public endpoint: Authenticate username/password and return signed JWT.
 */
authRouter.post("/login", loginHandler);

export default authRouter;
