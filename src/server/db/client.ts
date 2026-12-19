import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";

export type KnowledgeDatabase = NodePgDatabase<Record<string, never>>;

export interface DbHandle {
  client: pg.Client;
  db: KnowledgeDatabase;
}

export interface HyperdriveBinding {
  connectionString: string;
}

/** Safe localhost default for fresh clones (`npm run db:migrate`, `db:seed`). */
export const DEFAULT_LOCAL_DATABASE_URL = "postgres://postgres:1855@localhost:5432/norstar";
/** Committed *_test database; reset refuses anything that does not end in _test. */
export const DEFAULT_TEST_DATABASE_URL = "postgres://postgres:1855@localhost:5432/norstar_knowledge_test";

export function databaseUrl(env: { DATABASE_URL?: string } = process.env): string {
  return env.DATABASE_URL?.trim() || DEFAULT_LOCAL_DATABASE_URL;
}

/** Connection/open failure; routes surface this as 503, never a stack trace. */
export class DatabaseUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("the knowledge database is not reachable");
    this.name = "DatabaseUnavailableError";
    this.cause = cause;
  }
}

/**
 * One pg client per request. Hyperdrive keeps the underlying TCP pool warm
 * between requests; the client is still closed with ctx.waitUntil afterwards.
 */
export async function openDatabase(hyperdrive: HyperdriveBinding): Promise<DbHandle> {
  if (!hyperdrive?.connectionString) throw new DatabaseUnavailableError();
  const client = new pg.Client({
    connectionString: hyperdrive.connectionString,
    // Fail fast on unreachable databases; Hyperdrive is not a long-lived pool.
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    query_timeout: 12_000,
  });
  try {
    await client.connect();
  } catch (error) {
    try { await client.end(); } catch { /* already closed */ }
    throw new DatabaseUnavailableError(error);
  }
  const db = drizzle(client);
  return { client, db };
}

/** Locals shape installed by src/middleware.ts for every /api/v1 request. */
export interface KnowledgeLocals {
  getKnowledgeDb?: () => Promise<KnowledgeDatabase>;
}

/** Pages and routes get the request-scoped database through this accessor. */
export function getDatabase(locals: unknown): Promise<KnowledgeDatabase> {
  const opener = typeof locals === "object" && locals !== null && "getKnowledgeDb" in locals
    ? locals.getKnowledgeDb
    : undefined;
  if (typeof opener !== "function") return Promise.reject(new DatabaseUnavailableError());
  return opener();
}
