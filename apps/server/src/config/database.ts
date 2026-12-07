import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

export function createDatabaseClient(connectionString: string) {
  const url = new URL(connectionString);
  if (/\.neon\.(tech|com)$/.test(url.hostname)) {
    url.searchParams.set("sslmode", "verify-full");
  }

  return new PrismaClient({
    adapter: new PrismaPg(
      {
        connectionString: url.toString(),
        connectionTimeoutMillis: 10_000,
        idleTimeoutMillis: 30_000,
        max: 5,
      },
      {
        onPoolError: () => console.error("A PostgreSQL pool connection failed."),
        onConnectionError: () => console.error("A PostgreSQL connection failed."),
      },
    ),
  });
}
