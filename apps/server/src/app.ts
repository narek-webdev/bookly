import { extname, join } from "node:path";
import cookieParser from "cookie-parser";
import express, { type Router } from "express";
import helmet from "helmet";
import { API_PREFIX, HEALTH_PATH, type HealthResponse } from "@bookly/shared";
import type { ApiSecurityConfig } from "./config/auth.js";
import { NotFoundError } from "./core/errors/AppError.js";
import { createDocsRouter } from "./docs/router.js";
import { handleError } from "./middlewares/errorHandler.js";
import { limitRequests } from "./middlewares/rateLimit.js";

interface ApiOptions {
  security: ApiSecurityConfig;
  authRouter: Router;
  schedulingRouter?: Router;
  bookingRouter?: Router;
}

export function createApp(clientDirectory?: string, api?: ApiOptions) {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { upgradeInsecureRequests: null },
      },
    }),
  );

  const authPath = `${API_PREFIX}/auth`;
  if (api) {
    const { security } = api;
    app.set("trust proxy", security.trustProxyHops || false);
    app.use(authPath, (_request, response, next) => {
      response.set("Cache-Control", "no-store");
      next();
    });
    app.use(
      "/api",
      limitRequests(
        security.apiRateLimit,
        security.apiRateWindowMs,
        security.trustProxyHops,
        security.renderEdge,
      ),
    );
    app.use(API_PREFIX, cookieParser());
    app.use(authPath, api.authRouter);
    if (api.schedulingRouter) app.use(API_PREFIX, api.schedulingRouter);
    if (api.bookingRouter) app.use(API_PREFIX, api.bookingRouter);
  }

  app.get(HEALTH_PATH, (_request, response) => {
    response.set("Cache-Control", "no-store").json({
      success: true,
      data: { status: "ok" },
    } satisfies HealthResponse);
  });

  app.use("/api/docs", createDocsRouter(api?.security.origin));

  app.use("/api", () => {
    throw new NotFoundError("NOT_FOUND", "API endpoint not found.");
  });

  if (clientDirectory) {
    app.use(express.static(clientDirectory, { index: false, redirect: false }));
    app.get("/{*path}", (request, response, next) => {
      response.vary("Accept");
      if (
        extname(request.path) ||
        !request.get("Accept")?.toLowerCase().includes("text/html") ||
        !request.accepts("html")
      ) {
        next();
        return;
      }

      response.set("Cache-Control", "no-cache").sendFile(join(clientDirectory, "index.html"));
    });
  }

  app.use(handleError);
  return app;
}
