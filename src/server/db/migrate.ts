#!/usr/bin/env tsx
// Node-side migration runner (never runs in the Worker).
// Usage: DATABASE_URL=postgres://... npm run db:migrate
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { databaseUrl } from "./client";

export async function runMigrations(url: string): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    // Module-relative path, so the runner works from any cwd.
    await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL("../../../drizzle", import.meta.url)) });
  } finally {
    await client.end();
  }
}

const invokedDirectly = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop() ?? "");
if (invokedDirectly) {
  await runMigrations(databaseUrl()).then(() => console.log("Migrations applied."));
}
