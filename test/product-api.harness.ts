import type { APIContext } from "astro";
import pg from "pg";
import { onRequest } from "../src/middleware";
import { runMigrations } from "../src/server/db/migrate";
import { runSeed } from "../src/server/db/seed";
import { resetDatabase } from "../src/server/db/reset";

import * as health from "../src/pages/api/v1/health";
import * as catalogue from "../src/pages/api/v1/catalogue";
import * as categories from "../src/pages/api/v1/categories/index";
import * as category from "../src/pages/api/v1/categories/[code]";
import * as grades from "../src/pages/api/v1/grades/index";
import * as grade from "../src/pages/api/v1/grades/[code]";
import * as products from "../src/pages/api/v1/products/index";
import * as product from "../src/pages/api/v1/products/[code]";
import * as colours from "../src/pages/api/v1/colours/index";
import * as colour from "../src/pages/api/v1/colours/[code]";
import * as changes from "../src/pages/api/v1/changes";
import * as openapi from "../src/pages/api/v1/openapi.json";
import * as catchAll from "../src/pages/api/v1/[...path]";
import * as adminCsrfRoute from "../src/pages/api/v1/admin/csrf";
import * as adminChangesRoute from "../src/pages/api/v1/admin/changes";
import * as adminCategories from "../src/pages/api/v1/admin/categories";
import * as adminCategory from "../src/pages/api/v1/admin/categories/[code]";
import * as adminGrades from "../src/pages/api/v1/admin/grades";
import * as adminGrade from "../src/pages/api/v1/admin/grades/[code]";
import * as adminProducts from "../src/pages/api/v1/admin/products";
import * as adminProduct from "../src/pages/api/v1/admin/products/[code]";
import * as adminColours from "../src/pages/api/v1/admin/colours";
import * as adminColour from "../src/pages/api/v1/admin/colours/[code]";

/** Dedicated local test database; reset refuses anything not ending _test. */
export const DATABASE_URL = process.env.DATABASE_URL
  ?? "postgres://norstar:norstar_local_only@127.0.0.1:5432/norstar_knowledge_test";
export const DEV_EMAIL = "admin@example.test";
export const UNREACHABLE_URL = "postgres://norstar@127.0.0.1:1/norstar_knowledge_test";

export async function freshDatabase(): Promise<void> {
  await resetDatabase(DATABASE_URL);
  await runMigrations(DATABASE_URL);
  await runSeed(DATABASE_URL);
}

type Handler = (context: APIContext) => Promise<Response> | Response;
type RouteModule = Record<string, Handler | boolean | undefined>;

const exact: Record<string, RouteModule> = {
  "/api/v1/health": health,
  "/api/v1/catalogue": catalogue,
  "/api/v1/categories": categories,
  "/api/v1/grades": grades,
  "/api/v1/products": products,
  "/api/v1/colours": colours,
  "/api/v1/changes": changes,
  "/api/v1/openapi.json": openapi,
  "/api/v1/admin/csrf": adminCsrfRoute,
  "/api/v1/admin/changes": adminChangesRoute,
  "/api/v1/admin/categories": adminCategories,
  "/api/v1/admin/grades": adminGrades,
  "/api/v1/admin/products": adminProducts,
  "/api/v1/admin/colours": adminColours,
};
const dynamic: [RegExp, RouteModule][] = [
  [/^\/api\/v1\/categories\/([^/]+)$/, category],
  [/^\/api\/v1\/grades\/([^/]+)$/, grade],
  [/^\/api\/v1\/products\/([^/]+)$/, product],
  [/^\/api\/v1\/colours\/([^/]+)$/, colour],
  [/^\/api\/v1\/admin\/categories\/([^/]+)$/, adminCategory],
  [/^\/api\/v1\/admin\/grades\/([^/]+)$/, adminGrade],
  [/^\/api\/v1\/admin\/products\/([^/]+)$/, adminProduct],
  [/^\/api\/v1\/admin\/colours\/([^/]+)$/, adminColour],
];

export interface RequestOptions {
  /** Point the request at a different database (e.g. an unreachable one). */
  hyperdriveUrl?: string;
  /** When false, the development admin path is disabled for this request. */
  devAdmin?: boolean;
}

/** Runs the real Astro middleware and route module with a mocked runtime. */
export async function request(path: string, init?: RequestInit, options?: RequestOptions): Promise<Response> {
  const url = new URL(path, "http://localhost");
  const req = new Request(url, init);
  const tasks: Promise<unknown>[] = [];
  const locals = {
    runtime: {
      env: {
        HYPERDRIVE: { connectionString: options?.hyperdriveUrl ?? DATABASE_URL },
        ADMIN_ALLOWED_EMAILS: DEV_EMAIL,
        ADMIN_DEV_MODE: options?.devAdmin === false ? "" : "true",
        ADMIN_DEV_EMAIL: DEV_EMAIL,
        ADMIN_DEV_CSRF_SECRET: "test-dev-secret-not-for-production",
        TEAM_DOMAIN: "",
        POLICY_AUD: "",
      },
      ctx: { waitUntil(promise: Promise<unknown>) { tasks.push(promise); } },
    },
  };

  let route: RouteModule = exact[url.pathname] ?? catchAll;
  let params: Record<string, string> = {};
  if (!exact[url.pathname]) {
    for (const [pattern, module] of dynamic) {
      const match = url.pathname.match(pattern);
      if (match) {
        route = module;
        params = { code: decodeURIComponent(match[1]!) };
        break;
      }
    }
  }

  const context = { request: req, url, params, locals } as unknown as APIContext;
  const handler = route[req.method] ?? route.ALL ?? route.GET;
  const next = (): Promise<Response> => {
    if (typeof handler !== "function") return Promise.resolve(new Response("no handler", { status: 500 }));
    return Promise.resolve(handler(context));
  };
  const response = await onRequest(context, next as never);
  await Promise.allSettled(tasks);
  return response instanceof Response ? response : new Response("no handler", { status: 500 });
}

export const devHeaders = { "X-Norstar-Dev-Admin": DEV_EMAIL };

export interface CsrfSession { cookie: string; token: string }

export async function adminCsrf(): Promise<CsrfSession> {
  const response = await request("/api/v1/admin/csrf", { headers: devHeaders });
  if (response.status !== 200) throw new Error(`csrf issuance failed: ${response.status}`);
  const body = await response.json() as { token: string };
  const cookie = (response.headers.get("set-cookie") ?? "").split(";")[0];
  return { cookie, token: body.token };
}

export function adminWrite(
  path: string, method: "POST" | "PATCH", body: unknown, csrf?: CsrfSession, options?: RequestOptions,
): Promise<Response> {
  return request(path, {
    method,
    headers: {
      "content-type": "application/json",
      ...devHeaders,
      ...(csrf ? { cookie: csrf.cookie, "X-Norstar-Csrf": csrf.token } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }, options);
}

export async function jsonBody<T = Record<string, unknown>>(response: Response): Promise<T> {
  return response.json() as Promise<T>;
}

/** Direct SQL only for test fixtures/assertions (UUIDs are admin-internal). */
export async function withSql<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  try {
    await client.connect();
    return await work(client);
  } finally {
    await client.end();
  }
}

export async function ids(): Promise<{ categories: Record<string, string>; grades: Record<string, string> }> {
  return withSql(async (client) => {
    const categories = await client.query<{ code: string; id: string }>("select code, id from categories");
    const grades = await client.query<{ code: string; id: string }>("select code, id from grades");
    return {
      categories: Object.fromEntries(categories.rows.map((row) => [row.code, row.id])),
      grades: Object.fromEntries(grades.rows.map((row) => [row.code, row.id])),
    };
  });
}
