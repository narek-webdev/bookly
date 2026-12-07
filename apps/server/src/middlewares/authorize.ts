import type { UserRole } from "@bookly/shared";
import type { RequestHandler } from "express";
import { ForbiddenError, UnauthorizedError } from "../core/errors/AppError.js";

export function authorize(...roles: UserRole[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.authUser) throw new UnauthorizedError();
    if (!roles.includes(request.authUser.role)) throw new ForbiddenError();
    next();
  };
}
