import { UserRole } from "@bookly/shared";
import express, { type RequestHandler } from "express";
import type { ApiSecurityConfig } from "../config/auth.js";
import { authorize } from "../middlewares/authorize.js";
import { protectMutations } from "../middlewares/csrf.js";
import { requireJson } from "../middlewares/validate.js";
import type { BookingController } from "../modules/bookings/presentation/BookingController.js";
import type { DashboardController } from "../modules/dashboard/presentation/DashboardController.js";

export function createBookingRouter(
  bookings: BookingController,
  dashboard: DashboardController,
  authenticate: RequestHandler,
  config: ApiSecurityConfig,
) {
  const router = express.Router();
  const customer = [authenticate, authorize(UserRole.CUSTOMER)];
  const admin = [authenticate, authorize(UserRole.ADMIN)];
  const csrf = protectMutations(config.origin);
  const json = [requireJson, express.json({ limit: config.jsonBodyLimitBytes, inflate: false })];

  router.use(["/bookings", "/admin/bookings", "/admin/dashboard"], (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  router.post("/bookings", customer, csrf, json, bookings.create);
  router.get("/bookings/me", customer, bookings.listMine);
  router.get("/bookings/:id", authenticate, bookings.get);
  router.patch("/bookings/:id/cancel", authenticate, csrf, bookings.cancel);
  router.get("/admin/bookings", admin, bookings.listAdmin);
  router.patch("/admin/bookings/:id/status", admin, csrf, json, bookings.updateStatus);
  router.get("/admin/dashboard", admin, dashboard.get);
  return router;
}
