import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

type DatabaseVariable = "DATABASE_URL" | "DIRECT_DATABASE_URL" | "TEST_DATABASE_URL";

export class DatabaseConfigurationError extends Error {}

export function loadRootEnvironment() {
  const envFile = new URL("../../../../.env", import.meta.url);
  if (existsSync(envFile)) loadEnvFile(envFile);
}

function parseDatabaseUrl(value: string | undefined, name: DatabaseVariable): URL {
  const url = value ? URL.parse(value) : null;
  if (
    !url ||
    (url.protocol !== "postgresql:" && url.protocol !== "postgres:") ||
    !url.hostname ||
    !url.username ||
    url.pathname.length < 2
  ) {
    throw new DatabaseConfigurationError(`Set ${name} to a valid PostgreSQL connection string.`);
  }
  return url;
}

function isNeon(url: URL) {
  return /\.neon\.(tech|com)$/.test(url.hostname);
}

function isPooled(url: URL) {
  return url.hostname.split(".")[0]?.endsWith("-pooler") ?? false;
}

function directHost(url: URL) {
  return url.hostname.replace(/-pooler\./, ".");
}

function sameEndpoint(left: URL, right: URL) {
  const normalizedHost = (url: URL) =>
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ? "loopback" : directHost(url);
  return (
    normalizedHost(left) === normalizedHost(right) &&
    (left.port || "5432") === (right.port || "5432")
  );
}

export function readDatabaseUrl(name: DatabaseVariable, env = process.env): string {
  const url = parseDatabaseUrl(env[name], name);

  if (isNeon(url) && name !== "DATABASE_URL" && isPooled(url)) {
    throw new DatabaseConfigurationError(`Use a direct Neon connection for ${name}.`);
  }

  if (name === "DIRECT_DATABASE_URL" && env.DATABASE_URL) {
    const runtime = parseDatabaseUrl(env.DATABASE_URL, "DATABASE_URL");
    if (!sameEndpoint(url, runtime) || url.pathname !== runtime.pathname) {
      throw new DatabaseConfigurationError(
        "The direct and runtime URLs must target the same database.",
      );
    }
  }

  if (name === "TEST_DATABASE_URL") {
    if (env.NODE_ENV === "production" || url.pathname !== "/bookly_test") {
      throw new DatabaseConfigurationError(
        "Database tests require a dedicated bookly_test database outside production.",
      );
    }

    const runtimeUrls = (["DATABASE_URL", "DIRECT_DATABASE_URL"] as const).flatMap((variable) =>
      env[variable] ? [parseDatabaseUrl(env[variable], variable)] : [],
    );
    if (isNeon(url) && runtimeUrls.length === 0) {
      throw new DatabaseConfigurationError(
        "Configure a runtime URL so the Neon test branch can be checked against it.",
      );
    }
    if (
      runtimeUrls.some(
        (runtime) =>
          sameEndpoint(runtime, url) && (isNeon(url) || runtime.pathname === url.pathname),
      )
    ) {
      throw new DatabaseConfigurationError(
        "The test connection must be isolated from the runtime database.",
      );
    }
  }

  if (isNeon(url)) {
    url.searchParams.set("sslmode", "require");
    url.searchParams.set("sslaccept", "strict");
  }
  return url.toString();
}
