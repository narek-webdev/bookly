import type { RequestHandler } from "express";
import { AppError } from "../core/errors/AppError.js";

const mutationMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function protectMutations(origin: string): RequestHandler {
  return (request, _response, next) => {
    if (mutationMethods.has(request.method) && request.get("Origin") !== origin) {
      throw new AppError(403, "CSRF_VALIDATION_FAILED", "Request origin is not trusted.");
    }
    next();
  };
}
