import { randomBytes } from "node:crypto";
import { UserRole } from "@bookly/shared";
import { readAuthConfig } from "../../src/config/auth.js";
import type { UserCredentials } from "../../src/modules/users/domain/User.js";

export const testSecret = randomBytes(32).toString("hex");
export const origin = "https://bookly.example.test";
export const password = " Valid password 🔑 ";
export const registration = {
  firstName: "Sample",
  lastName: "Customer",
  email: "customer@example.test",
  password,
};

export const user: UserCredentials = {
  id: "d5bfd74a-c823-4d7f-9b94-e7a709033166",
  firstName: registration.firstName,
  lastName: registration.lastName,
  email: registration.email,
  passwordHash: "stored-fixture-hash",
  role: UserRole.CUSTOMER,
  createdAt: new Date("2026-12-06T12:00:00.000Z"),
  updatedAt: new Date("2026-12-06T13:00:00.000Z"),
};

export function authConfig(env: NodeJS.ProcessEnv = {}) {
  return readAuthConfig({
    JWT_SECRET: testSecret,
    APP_ORIGIN: origin,
    ...env,
  });
}
