import { randomUUID } from "node:crypto";
import { UserRole } from "@bookly/shared";
import bcrypt from "bcrypt";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedAdministrator } from "../../prisma/seed-data.js";
import { createApp } from "../../src/app.js";
import { loadRootEnvironment, readDatabaseUrl } from "../../src/config/env.js";
import { createContainer } from "../../src/container/index.js";
import { JwtTokenService } from "../../src/infrastructure/security/JwtTokenService.js";
import { authorize } from "../../src/middlewares/authorize.js";
import { SESSION_COOKIE } from "../../src/modules/auth/presentation/AuthController.js";
import { PrismaUserRepository } from "../../src/modules/users/infrastructure/PrismaUserRepository.js";
import { authConfig, origin, password, registration, testSecret } from "../support/auth.js";

loadRootEnvironment();
const { database, api, authenticate } = createContainer(
  readDatabaseUrl("TEST_DATABASE_URL"),
  authConfig({ AUTH_RATE_LIMIT: "100" }),
);
const authRouter = express.Router();
authRouter.use(api.authRouter);
authRouter.get("/fixture/admin", authenticate, authorize(UserRole.ADMIN), (_req, res) =>
  res.sendStatus(204),
);
const app = createApp(undefined, { ...api, authRouter });
const base = "/api/v1/auth";
const runId = randomUUID();
const email = (label: string) => `${runId}-${label}@example.test`;
const customerEmail = email("customer");
const adminEmail = email("admin");
const fixtureEmails = [
  customerEmail,
  adminEmail,
  email("duplicates"),
  email("race"),
  email("constraint"),
  email("invalid"),
  email("browser"),
  email("expired"),
  email("customer-role"),
  email("origin"),
];
const fixtureFilter = { email: { in: fixtureEmails } };
let isolated = false;

beforeAll(async () => {
  const target = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (target[0]?.name !== "bookly_test")
    throw new Error("Expected the isolated bookly_test database.");
  isolated = true;
  await seedAdministrator(database, {
    ADMIN_EMAIL: adminEmail,
    ADMIN_PASSWORD: password,
    ADMIN_FIRST_NAME: "Integration",
    ADMIN_LAST_NAME: "Administrator",
  });
}, 30_000);

afterAll(async () => {
  try {
    if (isolated) {
      await database.user.deleteMany({ where: fixtureFilter });
      expect(await database.user.count({ where: fixtureFilter })).toBe(0);
    }
  } finally {
    await database.$disconnect();
  }
}, 30_000);

const register = (accountEmail: string) =>
  request(app)
    .post(`${base}/register`)
    .set("Origin", origin)
    .send({ ...registration, email: accountEmail });

const login = (accountEmail: string, attempt = password) =>
  request(app)
    .post(`${base}/login`)
    .set("Origin", origin)
    .send({ email: accountEmail, password: attempt });

describe("authentication against isolated PostgreSQL", () => {
  it("registers a CUSTOMER, persists a cost-12 hash, and omits password and cookies", async () => {
    const response = await register(` ${customerEmail.toUpperCase()} `).expect(201);
    const persisted = await database.user.findUniqueOrThrow({ where: { email: customerEmail } });

    expect(persisted.role).toBe(UserRole.CUSTOMER);
    expect(persisted.passwordHash).not.toBe(password);
    expect(bcrypt.getRounds(persisted.passwordHash)).toBe(12);
    expect(await bcrypt.compare(password, persisted.passwordHash)).toBe(true);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.body).toEqual({
      success: true,
      data: {
        id: persisted.id,
        firstName: persisted.firstName,
        lastName: persisted.lastName,
        email: customerEmail,
        role: UserRole.CUSTOMER,
        createdAt: persisted.createdAt.toISOString(),
        updatedAt: persisted.updatedAt.toISOString(),
      },
    });
  }, 30_000);

  it("rejects exact and case-insensitive duplicates", async () => {
    const address = email("duplicates");
    await register(address).expect(201);
    for (const variant of [address, ` ${address.toUpperCase()} `]) {
      const response = await register(variant).expect(409);
      expect(response.body.error.code).toBe("EMAIL_ALREADY_EXISTS");
    }
    expect(await database.user.count({ where: { email: address } })).toBe(1);
  }, 30_000);

  it("permits one concurrent HTTP registration and maps a direct unique-constraint race to conflict", async () => {
    const address = email("race");
    const responses = await Promise.all([register(address), register(address.toUpperCase())]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)?.body.error.code).toBe(
      "EMAIL_ALREADY_EXISTS",
    );
    expect(await database.user.count({ where: { email: address } })).toBe(1);

    const uniqueEmail = email("constraint");
    const users = new PrismaUserRepository(database);
    const input = {
      firstName: "Concurrent",
      lastName: "Fixture",
      email: uniqueEmail,
      passwordHash: await bcrypt.hash(password, 12),
      role: UserRole.CUSTOMER,
    };
    const writes = await Promise.allSettled([
      users.create(input),
      users.create({ ...input, email: uniqueEmail.toUpperCase() }),
    ]);
    expect(writes.filter((write) => write.status === "fulfilled")).toHaveLength(1);
    expect(writes.find((write) => write.status === "rejected")?.reason).toMatchObject({
      code: "EMAIL_ALREADY_EXISTS",
    });
    expect(await database.user.count({ where: { email: uniqueEmail } })).toBe(1);
  }, 30_000);

  it("rejects invalid registration and mass-assigned ADMIN roles before inserting", async () => {
    const address = email("invalid");
    for (const overrides of [{ role: UserRole.ADMIN }, { firstName: " " }, { password: "short" }]) {
      const result = await request(app)
        .post(`${base}/register`)
        .set("Origin", origin)
        .send({ ...registration, email: address, ...overrides })
        .expect(400);
      expect(result.body.error.code).toBe("VALIDATION_ERROR");
    }
    expect(await database.user.count({ where: { email: address } })).toBe(0);
  }, 30_000);

  it("logs in a seeded admin and grants administrator access", async () => {
    const result = await login(adminEmail.toUpperCase())
      .expect(200)
      .expect("Cache-Control", "no-store");
    const header = result.headers["set-cookie"]?.[0];
    expect(header).toEqual(
      expect.stringMatching(/bookly_session=.+; Max-Age=3600;.*HttpOnly; SameSite=Lax/),
    );
    const cookie = String(header).split(";")[0]!;
    expect(result.body.data.role).toBe(UserRole.ADMIN);
    expect(result.body.data).not.toHaveProperty("passwordHash");
    expect(result.text).not.toContain(cookie.split("=")[1]);
    await request(app).get(`${base}/fixture/admin`).set("Cookie", cookie).expect(204);
  }, 30_000);

  it("rejects bad and unknown credentials with identical safe JSON", async () => {
    const bad = await login(adminEmail, "wrong password").expect(401);
    const unknown = await login(email("unknown")).expect(401);
    expect(bad.body).toEqual(unknown.body);
    expect(bad.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(bad.headers["set-cookie"]).toBeUndefined();
    expect(unknown.headers["set-cookie"]).toBeUndefined();
  }, 30_000);

  it("logs a customer in, retrieves the session profile, clears the browser cookie, and rejects access afterward", async () => {
    const address = email("browser");
    await register(address).expect(201);
    const browser = request.agent(app);
    await browser.get(`${base}/me`).expect(401);
    const loggedIn = await browser
      .post(`${base}/login`)
      .set("Origin", origin)
      .send({ email: address, password })
      .expect(200)
      .expect("Set-Cookie", /HttpOnly/);
    expect(loggedIn.body.data.email).toBe(address);
    await browser.get(`${base}/me`).expect(200, loggedIn.body);
    await browser.get(`${base}/fixture/admin`).expect(403);
    await browser
      .post(`${base}/logout`)
      .set("Origin", origin)
      .expect(204)
      .expect("Set-Cookie", /bookly_session=; Path=\/; Expires=Thu, 01 Jan 1970/);
    await browser.get(`${base}/me`).expect(401);
  }, 30_000);

  it("rejects invalid and expired JWTs for a real database account", async () => {
    const created = await register(email("expired")).expect(201);
    const expired = new JwtTokenService(testSecret, () => Date.now() - 3_600_000).sign({
      id: created.body.data.id,
      role: UserRole.CUSTOMER,
    });
    for (const token of [expired, "not-a-jwt"]) {
      await request(app).get(`${base}/me`).set("Cookie", `${SESSION_COOKIE}=${token}`).expect(401);
    }
  }, 30_000);

  it("uses the current database role when a signed role is stale", async () => {
    const address = email("customer-role");
    const created = await register(address).expect(201);
    const roleClaim = new JwtTokenService(testSecret).sign({
      id: created.body.data.id,
      role: UserRole.ADMIN,
    });
    await request(app)
      .get(`${base}/fixture/admin`)
      .set("Cookie", `${SESSION_COOKIE}=${roleClaim}`)
      .expect(403);
  }, 30_000);

  it("blocks untrusted cross-origin mutations without creating an account", async () => {
    for (const route of ["register", "login", "logout"]) {
      const response = await request(app)
        .post(`${base}/${route}`)
        .set("Origin", "https://outside.example.test")
        .send({ ...registration, email: email("origin") })
        .expect(403);
      expect(response.body.error.code).toBe("CSRF_VALIDATION_FAILED");
    }
    expect(await database.user.count({ where: { email: email("origin") } })).toBe(0);
  }, 30_000);
});
