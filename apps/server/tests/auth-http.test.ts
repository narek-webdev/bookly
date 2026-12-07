import { UserRole } from "@bookly/shared";
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { IPasswordHasher } from "../src/core/interfaces/IPasswordHasher.js";
import { JwtTokenService } from "../src/infrastructure/security/JwtTokenService.js";
import { authenticate } from "../src/middlewares/authenticate.js";
import { authorize } from "../src/middlewares/authorize.js";
import { protectMutations } from "../src/middlewares/csrf.js";
import { handleError } from "../src/middlewares/errorHandler.js";
import { AuthService } from "../src/modules/auth/application/AuthService.js";
import { AuthController, SESSION_COOKIE } from "../src/modules/auth/presentation/AuthController.js";
import { createAuthRouter } from "../src/modules/auth/presentation/auth.routes.js";
import type { IUserRepository } from "../src/modules/users/domain/IUserRepository.js";
import { authConfig, origin, password, registration, testSecret, user } from "./support/auth.js";

const base = "/api/v1/auth";
const identity = { id: user.id, role: user.role };

function fixture(env: NodeJS.ProcessEnv = {}) {
  const { security } = authConfig(env);
  const tokens = new JwtTokenService(testSecret);
  const users = {
    findByEmail: vi.fn<IUserRepository["findByEmail"]>().mockResolvedValue(user),
    findById: vi.fn<IUserRepository["findById"]>().mockResolvedValue(user),
    create: vi.fn<IUserRepository["create"]>().mockResolvedValue(user),
  };
  const passwords: IPasswordHasher = {
    hash: async () => user.passwordHash,
    compare: async (attempt) => attempt === password,
  };
  const auth = new AuthService(users, passwords, tokens, "fixture-dummy-hash");
  const authenticateRequest = authenticate(tokens, auth, SESSION_COOKIE);
  const router = createAuthRouter(
    new AuthController(auth, security.secureCookies, 3_600_000),
    authenticateRequest,
    security,
  );
  router.get("/fixture/admin", authenticateRequest, authorize(UserRole.ADMIN), (_req, res) =>
    res.sendStatus(204),
  );
  router.get("/fixture/anonymous", authorize(UserRole.ADMIN));
  return { app: createApp(undefined, { security, authRouter: router }), tokens, users };
}

const sessionCookie = (token: string) => `${SESSION_COOKIE}=${token}`;

describe("authentication middleware and HTTP security", () => {
  it("rejects missing, malformed and expired cookies with the same safe 401", async () => {
    const { app } = fixture();
    const expired = new JwtTokenService(testSecret, () => Date.now() - 3_600_000).sign(identity);
    const expected = {
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication required." },
    };

    await request(app).get(`${base}/me`).expect(401, expected).expect("Cache-Control", "no-store");
    for (const token of ["invalid", expired]) {
      await request(app)
        .get(`${base}/me`)
        .set("Cookie", sessionCookie(token))
        .expect(401, expected);
    }
  });

  it("returns the persisted profile, rejects deleted accounts, and preserves unexpected errors as 500", async () => {
    const { app, tokens, users } = fixture();
    const cookie = sessionCookie(tokens.sign(identity));
    const result = await request(app).get(`${base}/me`).set("Cookie", cookie).expect(200);
    expect(users.findById).toHaveBeenCalledWith(identity.id);
    expect(result.body.data).toMatchObject(identity);
    expect(result.body.data).not.toHaveProperty("passwordHash");

    users.findById.mockResolvedValueOnce(null);
    await request(app).get(`${base}/me`).set("Cookie", cookie).expect(401);

    users.findById.mockRejectedValueOnce(new Error("fixture database detail"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const failed = await request(app).get(`${base}/me`).set("Cookie", cookie).expect(500);
      expect(failed.body.error).toEqual({
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      });
      expect(log).toHaveBeenCalledExactlyOnceWith(
        "Bookly encountered an unexpected request error.",
      );
    } finally {
      log.mockRestore();
    }
  });

  it("uses the persisted role in both directions and rejects authorization without authentication", async () => {
    const { app, tokens, users } = fixture();
    const admin = `${base}/fixture/admin`;
    await request(app).get(`${base}/fixture/anonymous`).expect(401);
    await request(app)
      .get(admin)
      .set("Cookie", sessionCookie(tokens.sign(identity)))
      .expect(403);
    await request(app)
      .get(admin)
      .set("Cookie", sessionCookie(tokens.sign({ ...identity, role: UserRole.ADMIN })))
      .expect(403);
    users.findById.mockResolvedValue({ ...user, role: UserRole.ADMIN });
    await request(app)
      .get(admin)
      .set("Cookie", sessionCookie(tokens.sign(identity)))
      .expect(204);
  });

  it("applies the exact Origin policy to all mutation methods", async () => {
    const app = express();
    app.use(protectMutations(origin));
    app.all("/fixture", (_req, res) => res.sendStatus(204));
    app.use(handleError);

    const client = request(app);
    for (const method of ["post", "put", "patch", "delete"] as const) {
      await client[method]("/fixture").expect(403);
      for (const untrusted of ["null", "https://other.example.test", `${origin}.invalid`]) {
        const response = await client[method]("/fixture").set("Origin", untrusted).expect(403);
        expect(response.body.error.code).toBe("CSRF_VALIDATION_FAILED");
      }
      await client[method]("/fixture").set("Origin", origin).expect(204);
    }
    await request(app).get("/fixture").expect(204);
  });

  it("guards login, registration and idempotent logout before invoking authentication", async () => {
    const { app, users } = fixture();
    for (const route of ["login", "register", "logout"]) {
      await request(app).post(`${base}/${route}`).set("Origin", "null").expect(403);
    }
    expect(users.findByEmail).not.toHaveBeenCalled();
    for (const cookie of ["", sessionCookie("expired-or-invalid")]) {
      await request(app)
        .post(`${base}/logout`)
        .set("Origin", origin)
        .set("Cookie", cookie)
        .expect(204)
        .expect("Set-Cookie", /bookly_session=; Path=\/; Expires=.*; HttpOnly; SameSite=Lax/);
    }
  });

  it("enforces content type, JSON size and parsing, and returns safe field errors", async () => {
    const { app } = fixture();
    const route = `${base}/register`;
    await request(app)
      .post(route)
      .set("Origin", origin)
      .type("form")
      .send(registration)
      .expect(415);
    await request(app)
      .post(route)
      .set("Origin", origin)
      .type("json")
      .send("{broken")
      .expect(400, {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Malformed JSON body." },
      });
    await request(app)
      .post(route)
      .set("Origin", origin)
      .send({ input: "x".repeat(17_000) })
      .expect(413);
    const invalid = await request(app)
      .post(route)
      .set("Origin", origin)
      .send({
        ...registration,
        email: "bad",
        role: UserRole.ADMIN,
        passwordHash: "should-not-be-echoed",
      })
      .expect(400);
    expect(invalid.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "email" }),
        { field: "body", message: "Unexpected field(s)." },
      ]),
    );
    expect(invalid.text).not.toContain("should-not-be-echoed");
  });

  it("shares a stricter limit across login and registration and ignores spoofed forwarding by default", async () => {
    const { app } = fixture({ AUTH_RATE_LIMIT: "1" });
    const email = registration.email;
    await request(app)
      .post(`${base}/login`)
      .set("Origin", origin)
      .set("X-Forwarded-For", "192.0.2.10")
      .send({ email, password: "incorrect" })
      .expect(401);

    const throttled = await request(app)
      .post(`${base}/register`)
      .set("Origin", origin)
      .set("X-Forwarded-For", "198.51.100.20")
      .send(registration)
      .expect(429)
      .expect("Retry-After", /\d+/)
      .expect("Cache-Control", "no-store");
    expect(throttled.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    await request(app).get("/api/v1/health").expect(200);
    await request(app).post("/api/v1/unknown").expect(404);
  });

  it("enforces a separate general API limit", async () => {
    const { app } = fixture({ API_RATE_LIMIT: "1" });
    await request(app).get("/api/v1/health").expect(200);
    await request(app).get("/api/v1/health").expect(429).expect("Retry-After", /\d+/);
  });

  it("uses the rightmost forwarded address only with an explicit one-proxy configuration", async () => {
    const { app } = fixture({ API_RATE_LIMIT: "1", TRUST_PROXY_HOPS: "1" });
    await request(app)
      .get("/api/v1/health")
      .set("X-Forwarded-For", "192.0.2.10, 198.51.100.11")
      .expect(200);
    await request(app)
      .get("/api/v1/health")
      .set("X-Forwarded-For", "192.0.2.20, 198.51.100.11")
      .expect(429);
    await request(app).get("/api/v1/health").set("X-Forwarded-For", "198.51.100.12").expect(200);
  });

  it("sets and clears a Secure production cookie with matching attributes and no JWT in JSON", async () => {
    const { app } = fixture({ NODE_ENV: "production" });
    const response = await request(app)
      .post(`${base}/login`)
      .set("Origin", origin)
      .send({ email: user.email, password })
      .expect(200)
      .expect(
        "Set-Cookie",
        /bookly_session=.+; Max-Age=3600; Path=\/; Expires=.*; HttpOnly; Secure; SameSite=Lax/,
      );
    expect(response.headers["set-cookie"]?.[0]).not.toContain("Domain=");
    const token = String(response.headers["set-cookie"]?.[0]).split(";")[0]?.split("=")[1];
    expect(token).toBeTruthy();
    expect(response.text).not.toContain(token);
    expect(Object.keys(response.body.data).sort()).toEqual([
      "createdAt",
      "email",
      "firstName",
      "id",
      "lastName",
      "role",
      "updatedAt",
    ]);
    await request(app)
      .post(`${base}/logout`)
      .set("Origin", origin)
      .expect(204)
      .expect("Set-Cookie", /bookly_session=; Path=\/; Expires=.*; HttpOnly; Secure; SameSite=Lax/);
  });
});
