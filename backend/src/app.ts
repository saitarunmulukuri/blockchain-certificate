/**
 * app.ts
 *
 * Express application factory.
 *
 * Creates and configures the Express app instance:
 *  1. Core middleware (JSON body parser, CORS, request logger)
 *  2. API routes
 *  3. 404 catch-all
 *  4. Centralised error handler
 *
 * The app instance is exported so that it can be imported by server.ts
 * (which attaches it to an HTTP server) and by future test suites
 * (which can import the app without starting a real server).
 */

import express, { Application } from "express";
import cors from "cors";
import morgan from "morgan";

import apiRouter from "./routes/index.js";
import { notFound } from "./middleware/notFound.js";
import { errorHandler } from "./middleware/errorHandler.js";

export function createApp(): Application {
  const app = express();

  // ------------------------------------------------------------------
  // 1. Core Middleware
  // ------------------------------------------------------------------

  /**
   * CORS — allow all origins during local development.
   * Tighten origin policy before any production deployment.
   */
  app.use(cors());

  /**
   * JSON body parser.
   * Sets a reasonable 10 MB limit to prevent trivially large payloads.
   * Certificate uploads use multipart/form-data and will be handled by
   * Multer separately in the certificate route (Stage B).
   */
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  /**
   * HTTP request logger.
   * 'dev' format: colour-coded, method + URL + status + response time.
   * Switch to 'combined' for Apache-style logs in production if needed.
   */
  app.use(morgan("dev"));

  // ------------------------------------------------------------------
  // 2. API Routes
  // ------------------------------------------------------------------

  let router: any = apiRouter;
  while (router && typeof router === "object" && "default" in router && typeof router.default !== "undefined") {
    router = router.default;
  }
  app.use("/api", router);


  // ------------------------------------------------------------------
  // 3. 404 handler — must come after all routes
  // ------------------------------------------------------------------

  app.use(notFound);

  // ------------------------------------------------------------------
  // 4. Centralised error handler — must be last
  // ------------------------------------------------------------------

  app.use(errorHandler);

  return app;
}
