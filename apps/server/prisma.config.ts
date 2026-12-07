import { defineConfig } from "prisma/config";
import { loadRootEnvironment, readDatabaseUrl } from "./src/config/env.js";

loadRootEnvironment();

const migrationTarget =
  process.env.BOOKLY_MIGRATION_TARGET === "test" ? "TEST_DATABASE_URL" : "DIRECT_DATABASE_URL";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env[migrationTarget] ? readDatabaseUrl(migrationTarget) : undefined,
  },
});
