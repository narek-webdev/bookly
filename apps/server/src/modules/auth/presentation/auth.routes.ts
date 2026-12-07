import { loginSchema, registerSchema } from "@bookly/shared";
import express, { type RequestHandler } from "express";
import type { ApiSecurityConfig } from "../../../config/auth.js";
import { protectMutations } from "../../../middlewares/csrf.js";
import { limitRequests } from "../../../middlewares/rateLimit.js";
import { requireJson, validate } from "../../../middlewares/validate.js";
import type { AuthController } from "./AuthController.js";

export function createAuthRouter(
  controller: AuthController,
  authenticate: RequestHandler,
  config: ApiSecurityConfig,
) {
  const router = express.Router();
  const throttle = limitRequests(
    config.authRateLimit,
    config.authRateWindowMs,
    config.trustProxyHops,
    config.renderEdge,
  );
  const csrf = protectMutations(config.origin);
  const json = express.json({ limit: config.jsonBodyLimitBytes, inflate: false });

  router.post(
    "/register",
    throttle,
    csrf,
    requireJson,
    json,
    validate(registerSchema, controller.register),
  );
  router.post("/login", throttle, csrf, requireJson, json, validate(loginSchema, controller.login));
  router.post("/logout", csrf, controller.logout);
  router.get("/me", authenticate, controller.me);
  return router;
}
