import { describe, expect, it } from "vitest";
import { readDatabaseUrl } from "../src/config/env.js";

describe("database environment guard", () => {
  it("never falls back to the runtime database when the test URL is absent", () => {
    expect(() =>
      readDatabaseUrl("TEST_DATABASE_URL", {
        DATABASE_URL: "postgresql://example@127.0.0.1/bookly",
      }),
    ).toThrow(/TEST_DATABASE_URL/);
  });

  it("rejects production mode for a test database", () => {
    expect(() =>
      readDatabaseUrl("TEST_DATABASE_URL", {
        NODE_ENV: "production",
        TEST_DATABASE_URL: "postgresql://example@127.0.0.1/bookly_test",
      }),
    ).toThrow(/outside production/);
  });

  it("recognizes a Neon pooler and direct host as the same branch", () => {
    expect(() =>
      readDatabaseUrl("TEST_DATABASE_URL", {
        DATABASE_URL: "postgresql://example@ep-production-pooler.example.neon.tech/neondb",
        TEST_DATABASE_URL: "postgresql://example@ep-production.example.neon.tech/bookly_test",
      }),
    ).toThrow(/isolated/);
  });

  it("requires a runtime connection to validate a hosted test branch", () => {
    expect(() =>
      readDatabaseUrl("TEST_DATABASE_URL", {
        TEST_DATABASE_URL: "postgresql://example@ep-test.example.neon.tech/bookly_test",
      }),
    ).toThrow(/runtime URL/);
  });

  it("allows a separate direct Neon test branch with verified TLS", () => {
    const parsed = new URL(
      readDatabaseUrl("TEST_DATABASE_URL", {
        DATABASE_URL: "postgresql://example@ep-production-pooler.example.neon.tech/neondb",
        TEST_DATABASE_URL: "postgresql://example@ep-test.example.neon.tech/bookly_test",
      }),
    );
    expect(parsed.searchParams.get("sslaccept")).toBe("strict");
  });

  it("requires direct migrations and rejects a different runtime branch", () => {
    const runtime = "postgresql://example@ep-production-pooler.example.neon.tech/neondb";
    expect(() =>
      readDatabaseUrl("DIRECT_DATABASE_URL", {
        DATABASE_URL: runtime,
        DIRECT_DATABASE_URL: runtime,
      }),
    ).toThrow(/direct Neon/);
    expect(() =>
      readDatabaseUrl("DIRECT_DATABASE_URL", {
        DATABASE_URL: runtime,
        DIRECT_DATABASE_URL: "postgresql://example@ep-test.example.neon.tech/neondb",
      }),
    ).toThrow(/same database/);
  });
});
