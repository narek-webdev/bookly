import type { RequestHandler } from "express";
import { UnauthorizedError } from "../core/errors/AppError.js";
import type { ITokenService } from "../core/interfaces/ITokenService.js";
import type { AuthService } from "../modules/auth/application/AuthService.js";

export function authenticate(
  tokens: ITokenService,
  users: Pick<AuthService, "currentUser">,
  cookieName: string,
): RequestHandler {
  return async (request, _response, next) => {
    const token: unknown = request.cookies?.[cookieName];
    const identity = typeof token === "string" ? tokens.verify(token) : null;
    if (!identity) throw new UnauthorizedError();

    request.authUser = await users.currentUser(identity.id);
    next();
  };
}
