import { access } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { createApp } from "./app.js";
import { AuthConfigurationError, readAuthConfig } from "./config/auth.js";
import { DatabaseConfigurationError, readDatabaseUrl } from "./config/env.js";
import { createContainer } from "./container/index.js";

const port = z.coerce
  .number()
  .int()
  .min(1)
  .max(65535)
  .safeParse(process.env.PORT ?? "3000");

if (!port.success) {
  console.error("PORT must be an integer between 1 and 65535.");
  process.exit(1);
}

const serveClient = process.argv.includes("--serve-client");
const clientDirectory = serveClient
  ? fileURLToPath(new URL("../../client/dist/", import.meta.url))
  : undefined;

if (clientDirectory) {
  try {
    await access(join(clientDirectory, "index.html"));
  } catch {
    console.error("The client build is missing. Run npm run build before starting Bookly.");
    process.exit(1);
  }
}

const host = serveClient ? "0.0.0.0" : "127.0.0.1";
let databaseUrl: string;
let authConfig: ReturnType<typeof readAuthConfig>;
try {
  databaseUrl = readDatabaseUrl("DATABASE_URL");
  authConfig = readAuthConfig();
} catch (error) {
  console.error(
    error instanceof DatabaseConfigurationError || error instanceof AuthConfigurationError
      ? error.message
      : "Invalid server configuration.",
  );
  process.exit(1);
}

const { database, api } = createContainer(databaseUrl, authConfig);

async function disconnectDatabase() {
  try {
    await database.$disconnect();
  } catch {
    console.error("Could not close the PostgreSQL connection cleanly.");
    process.exitCode = 1;
  }
}

try {
  await database.$connect();
  await database.$queryRaw`SELECT 1`;
} catch {
  console.error(
    "Bookly could not connect to PostgreSQL. Check DATABASE_URL and server availability.",
  );
  await disconnectDatabase();
  process.exit(1);
}

const server = createServer(createApp(clientDirectory, api));

server.on("listening", () => {
  console.info(`Bookly listening at http://${host}:${port.data}`);
});

server.on("error", (error) => {
  console.error(`Bookly could not start: ${error.message}`);
  process.exitCode = 1;
  void disconnectDatabase();
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => void disconnectDatabase()));
}

server.listen(port.data, host);
