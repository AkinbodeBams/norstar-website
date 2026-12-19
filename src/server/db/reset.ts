#!/usr/bin/env tsx
// Test-only reset: drop and recreate the application schema.
// Refuses any database whose name does not end with _test.
import pg from "pg";
import { databaseUrl, DEFAULT_TEST_DATABASE_URL } from "./client";

export function databaseName(url: string): string {
  try {
    const path = new URL(url).pathname;
    return decodeURIComponent(path.replace(/^\//, "").replace(/\/$/, ""));
  } catch {
    return "";
  }
}

export async function resetDatabase(url: string): Promise<void> {
  const name = databaseName(url);
  if (!name.endsWith("_test")) {
    throw new Error(`resetDatabase refuses to drop '${name || "unknown database"}': only *_test databases may be reset`);
  }
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    await client.query("drop schema if exists public, drizzle cascade; create schema public;");
  } finally {
    await client.end();
  }
}

const invokedDirectly = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop() ?? "");
if (invokedDirectly) {
  // Defaults to the committed *_test database; reset never touches anything else.
  await resetDatabase(databaseUrl({ DATABASE_URL: process.env.DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL }))
    .then(() => console.log("Database schema reset."));
}
