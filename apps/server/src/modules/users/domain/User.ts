import type { UserRole } from "@bookly/shared";

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export type UserCredentials = User & { passwordHash: string };
export type CreateUserData = Omit<UserCredentials, "id" | "createdAt" | "updatedAt">;
