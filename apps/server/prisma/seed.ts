import { createDatabaseClient } from "../src/config/database.js";
import {
  DatabaseConfigurationError,
  loadRootEnvironment,
  readDatabaseUrl,
} from "../src/config/env.js";
import { SeedError, readAdministrator, seedAdministrator, seedDemo } from "./seed-data.js";

try {
  loadRootEnvironment();
  const demo = process.argv.includes("--demo");
  const settings = demo ? undefined : readAdministrator(process.env);
  const database = createDatabaseClient(readDatabaseUrl("DIRECT_DATABASE_URL"));

  try {
    if (settings) {
      const created = await seedAdministrator(database, settings);
      console.info(created ? "Administrator created." : "Administrator already exists.");
    } else {
      const count = await seedDemo(database);
      console.info(`Demo slots created: ${count}.`);
    }
  } finally {
    await database.$disconnect();
  }
} catch (error) {
  console.error(
    error instanceof DatabaseConfigurationError || error instanceof SeedError
      ? error.message
      : "Database seed failed.",
  );
  process.exitCode = 1;
}
