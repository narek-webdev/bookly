import { randomBytes } from "node:crypto";
import { loginSchema, registerSchema } from "@bookly/shared";
import bcrypt from "bcrypt";
import jwt, { type Algorithm } from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { BcryptPasswordHasher } from "../src/infrastructure/security/BcryptPasswordHasher.js";
import {
  JWT_LIFETIME_SECONDS,
  JwtTokenService,
} from "../src/infrastructure/security/JwtTokenService.js";
import { authConfig, origin, password, registration, testSecret, user } from "./support/auth.js";

describe("shared authentication validation", () => {
  it("trims names, normalizes email and preserves password whitespace and UTF-8", () => {
    expect(
      registerSchema.parse({
        ...registration,
        firstName: " Sample  ",
        lastName: " Customer ",
        email: " CUSTOMER@EXAMPLE.TEST ",
      }),
    ).toEqual(registration);
  });

  it.each([
    { email: "invalid email" },
    { firstName: "  " },
    { lastName: "a".repeat(101) },
    { password: "short" },
    { password: "🔑".repeat(4) },
    { password: "🔑".repeat(19) },
    { role: "ADMIN" },
    { passwordHash: "fixture" },
    { id: user.id },
  ])("rejects invalid or unexpected input %#", (overrides) => {
    expect(registerSchema.safeParse({ ...registration, ...overrides }).success).toBe(false);
  });

  it("accepts existing login passwords below the registration minimum and enforces 72 UTF-8 bytes", () => {
    expect(loginSchema.safeParse({ email: user.email, password: " x " }).success).toBe(true);
    expect(loginSchema.safeParse({ email: user.email, password: "🔑".repeat(18) }).success).toBe(
      true,
    );
    expect(loginSchema.safeParse({ email: user.email, password: "🔑".repeat(19) }).success).toBe(
      false,
    );
    expect(loginSchema.safeParse({ email: user.email, password, role: "ADMIN" }).success).toBe(
      false,
    );
  });
});

describe("BcryptPasswordHasher", () => {
  const hasher = new BcryptPasswordHasher();

  it("hashes at cost 12, verifies existing bcrypt hashes, and detects mismatches", async () => {
    const existing = await bcrypt.hash(password, 12);
    const hash = await hasher.hash(password);
    expect(hash).not.toBe(password);
    expect(bcrypt.getRounds(hash)).toBe(12);
    await expect(hasher.compare(password, existing)).resolves.toBe(true);
    await expect(hasher.compare(password.trim(), hash)).resolves.toBe(false);
  });

  it("handles exactly 72 bytes and rejects an over-limit value without a truncated match", async () => {
    const exact = "🔑".repeat(18);
    const hash = await hasher.hash(exact);
    await expect(hasher.compare(exact, hash)).resolves.toBe(true);
    await expect(hasher.hash(exact + "x")).rejects.toThrow(RangeError);
    await expect(hasher.compare(exact + "x", hash)).resolves.toBe(false);
  });
});

describe("JwtTokenService", () => {
  const now = 1_796_559_600_000;
  const identity = { id: user.id, role: user.role };
  const service = new JwtTokenService(testSecret, () => now);
  const signed = (
    claims: Record<string, string | number | undefined>,
    algorithm: Algorithm = "HS256",
  ) =>
    jwt.sign(
      {
        sub: user.id,
        role: user.role,
        iss: "bookly",
        aud: "bookly-api",
        iat: now / 1000,
        exp: now / 1000 + JWT_LIFETIME_SECONDS,
        ...claims,
      },
      testSecret,
      { algorithm },
    );

  it("creates a verifiable HS256 token with an exact one-hour lifetime", () => {
    const decoded = jwt.decode(service.sign(identity), { complete: true });
    expect(decoded?.header.alg).toBe("HS256");
    expect(decoded?.payload).toMatchObject({
      sub: identity.id,
      role: identity.role,
      iat: now / 1000,
      exp: now / 1000 + JWT_LIFETIME_SECONDS,
    });
    expect(service.verify(service.sign(identity))).toEqual(identity);
  });

  it("rejects expiration exactly at the boundary, malformed tokens, and invalid signatures", () => {
    const token = service.sign(identity);
    const expiredService = new JwtTokenService(testSecret, () => now + JWT_LIFETIME_SECONDS * 1000);
    expect(expiredService.verify(token)).toBeNull();
    expect(service.verify("invalid.token")).toBeNull();
    expect(
      new JwtTokenService(randomBytes(32).toString("hex"), () => now).verify(token),
    ).toBeNull();
  });

  it.each([
    { sub: "invalid" },
    { role: "ROOT" },
    { aud: "different-api" },
    { iss: "different-issuer" },
    { iat: now / 1000 + 1, exp: now / 1000 + JWT_LIFETIME_SECONDS + 1 },
    { exp: now / 1000 + JWT_LIFETIME_SECONDS + 1 },
  ])("rejects signed tokens with unacceptable claims %#", (claims) => {
    expect(service.verify(signed(claims))).toBeNull();
  });

  it("rejects other signing algorithms and tokens without an expiry", () => {
    expect(service.verify(signed({}, "HS384"))).toBeNull();
    expect(
      service.verify(
        jwt.sign({ sub: user.id, role: user.role, iss: "bookly", aud: "bookly-api" }, testSecret),
      ),
    ).toBeNull();
  });
});

describe("auth environment", () => {
  it("uses secure cookies in production and disables proxy trust by default", () => {
    expect(authConfig({ NODE_ENV: "production" }).security).toMatchObject({
      origin,
      secureCookies: true,
      trustProxyHops: 0,
    });
    expect(authConfig({ TRUST_PROXY_HOPS: "1" }).security.trustProxyHops).toBe(1);
  });

  it.each([
    { JWT_SECRET: undefined },
    { JWT_SECRET: "short" },
    { JWT_SECRET: "a".repeat(64) },
    { JWT_EXPIRES_IN: "2h" },
    { APP_ORIGIN: "https://bookly.example.test/" },
    { APP_ORIGIN: "http://bookly.example.test", NODE_ENV: "production" },
    { APP_ORIGIN: undefined, NODE_ENV: "production" },
    { TRUST_PROXY_HOPS: "true" },
    { AUTH_RATE_LIMIT: "0" },
    { JSON_BODY_LIMIT_BYTES: "99999999" },
  ])("rejects unsafe or invalid runtime configuration %#", (env) => {
    expect(() => authConfig(env)).toThrow();
  });
});
