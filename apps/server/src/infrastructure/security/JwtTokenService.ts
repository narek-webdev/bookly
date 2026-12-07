import { userRoleSchema } from "@bookly/shared";
import jwt from "jsonwebtoken";
import { z } from "zod";
import type { AuthIdentity, ITokenService } from "../../core/interfaces/ITokenService.js";

export const JWT_LIFETIME_SECONDS = 3_600;

const issuer = "bookly";
const audience = "bookly-api";
const claimsSchema = z.object({
  sub: z.uuid(),
  role: userRoleSchema,
  iat: z.int().positive(),
  exp: z.int().positive(),
});

export class JwtTokenService implements ITokenService {
  constructor(
    private readonly secret: string,
    private readonly now: () => number = Date.now,
  ) {}

  sign(identity: AuthIdentity): string {
    return jwt.sign({ role: identity.role, iat: this.timestamp() }, this.secret, {
      algorithm: "HS256",
      subject: identity.id,
      expiresIn: JWT_LIFETIME_SECONDS,
      issuer,
      audience,
    });
  }

  verify(token: string): AuthIdentity | null {
    const now = this.timestamp();
    try {
      const claims = claimsSchema.safeParse(
        jwt.verify(token, this.secret, {
          algorithms: ["HS256"],
          issuer,
          audience,
          clockTimestamp: now,
        }),
      );
      if (
        !claims.success ||
        claims.data.iat > now ||
        claims.data.exp <= now ||
        claims.data.exp - claims.data.iat !== JWT_LIFETIME_SECONDS
      ) {
        return null;
      }
      return { id: claims.data.sub, role: claims.data.role };
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) return null;
      throw error;
    }
  }

  private timestamp(): number {
    return Math.floor(this.now() / 1000);
  }
}
