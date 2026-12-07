import type { UserRole } from "@bookly/shared";

export interface AuthIdentity {
  id: string;
  role: UserRole;
}

export interface ITokenService {
  sign(identity: AuthIdentity): string;
  verify(token: string): AuthIdentity | null;
}
