import { createServiceSchema, UserRole } from "@bookly/shared";
import express, { type RequestHandler } from "express";
import type { ApiSecurityConfig } from "../config/auth.js";
import { authorize } from "../middlewares/authorize.js";
import { protectMutations } from "../middlewares/csrf.js";
import { requireJson, validate } from "../middlewares/validate.js";
import type { ServiceController } from "../modules/services/presentation/ServiceController.js";
import type { SlotController } from "../modules/slots/presentation/SlotController.js";

export function createSchedulingRouter(
  services: ServiceController,
  slots: SlotController,
  authenticate: RequestHandler,
  config: ApiSecurityConfig,
) {
  const router = express.Router();
  const admin = [authenticate, authorize(UserRole.ADMIN)];
  const mutation = [...admin, protectMutations(config.origin)];
  const json = [requireJson, express.json({ limit: config.jsonBodyLimitBytes, inflate: false })];

  router.get("/admin/services", admin, services.listAdmin);
  router.get("/admin/slots", admin, slots.listAdmin);
  router.get("/services", services.listPublic);
  router.get("/services/:id/slots", slots.listAvailable);
  router.get("/services/:id", services.getPublic);
  router.post("/services", mutation, json, validate(createServiceSchema, services.create));
  router.post("/services/:id/slots", mutation, json, slots.create);
  router.patch("/services/:id", mutation, json, services.update);
  router.patch("/slots/:id", mutation, json, slots.update);
  router.delete("/services/:id", mutation, services.deactivate);
  router.delete("/slots/:id", mutation, slots.deactivate);
  return router;
}
