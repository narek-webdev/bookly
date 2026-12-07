import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { createDatabaseClient } from "../src/config/database.js";
import {
  DatabaseConfigurationError,
  loadRootEnvironment,
  readDatabaseUrl,
} from "../src/config/env.js";

function migrate(action: "deploy" | "status", test: boolean) {
  const variable = test ? "TEST_DATABASE_URL" : "DIRECT_DATABASE_URL";
  const url = readDatabaseUrl(variable);
  const require = createRequire(import.meta.url);
  const manifestPath = require.resolve("prisma/package.json");
  const { bin }: { bin: { prisma: string } } = require(manifestPath);
  const cli = resolve(dirname(manifestPath), bin.prisma);
  const result = spawnSync(process.execPath, [cli, "migrate", action], {
    encoding: "utf8",
    env: {
      ...process.env,
      BOOKLY_MIGRATION_TARGET: test ? "test" : "direct",
      [variable]: url,
    },
  });

  if (result.status !== 0) {
    const code = /\bP\d{4}\b/.exec(result.stderr ?? "")?.[0];
    throw new DatabaseConfigurationError(
      `Prisma migrate ${action} failed${code ? ` (${code})` : ""}. Check the ${variable} configuration and the migration history.`,
    );
  }

  console.info(
    `Prisma migrate ${action} succeeded on ${test ? "the test database" : "the direct connection"}.`,
  );
}

async function check() {
  for (const variable of ["DATABASE_URL", "DIRECT_DATABASE_URL"] as const) {
    const database = createDatabaseClient(readDatabaseUrl(variable));
    try {
      await database.$connect();
      await database.$queryRaw`SELECT 1`;
      console.info(`${variable}: PostgreSQL query succeeded.`);
    } catch {
      throw new DatabaseConfigurationError(`${variable}: PostgreSQL query failed.`);
    } finally {
      await database.$disconnect();
    }
  }
}

try {
  loadRootEnvironment();
  switch (process.argv[2]) {
    case "deploy":
      migrate("deploy", false);
      break;
    case "deploy-test":
      migrate("deploy", true);
      break;
    case "status":
      migrate("status", false);
      break;
    case "check":
      await check();
      break;
    default:
      throw new DatabaseConfigurationError("Choose deploy, deploy-test, status, or check.");
  }
} catch (error) {
  console.error(
    error instanceof DatabaseConfigurationError ? error.message : "Database operation failed.",
  );
  process.exitCode = 1;
}
