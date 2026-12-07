import type { ApiSuccess, LoginDTO, RegisterDTO, UserDTO } from "@bookly/shared";
import type { CookieOptions, RequestHandler, Response } from "express";
import { UnauthorizedError } from "../../../core/errors/AppError.js";
import type { AuthService } from "../application/AuthService.js";

export const SESSION_COOKIE = "bookly_session";

export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    secureCookies: boolean,
    private readonly sessionMaxAgeMs: number,
  ) {
    this.cookieOptions = { httpOnly: true, secure: secureCookies, sameSite: "lax", path: "/" };
  }

  register = async (input: RegisterDTO, response: Response): Promise<void> => {
    const data = await this.auth.register(input);
    response.status(201).json({ success: true, data } satisfies ApiSuccess<UserDTO>);
  };

  login = async (input: LoginDTO, response: Response): Promise<void> => {
    const { token, user } = await this.auth.login(input);
    response
      .cookie(SESSION_COOKIE, token, { ...this.cookieOptions, maxAge: this.sessionMaxAgeMs })
      .json({ success: true, data: user } satisfies ApiSuccess<UserDTO>);
  };

  logout: RequestHandler = (_request, response) => {
    response.clearCookie(SESSION_COOKIE, this.cookieOptions).status(204).end();
  };

  me: RequestHandler = (request, response) => {
    if (!request.authUser) throw new UnauthorizedError();
    response.json({ success: true, data: request.authUser } satisfies ApiSuccess<UserDTO>);
  };
}
