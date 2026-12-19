import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://norstar:norstar_local_only@127.0.0.1:5432/norstar_knowledge",
  },
  strict: true,
});
