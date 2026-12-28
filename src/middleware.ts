import type { APIContext, MiddlewareHandler } from "astro";
import { executionContext, testRuntimeEnv, workerBindings } from "./server/runtime";
import {
  DatabaseUnavailableError, openDatabase, type DbHandle,
} from "./server/db/client";
import {
  AuthError, BusinessRuleError, ConflictError, CsrfError, NotFoundError, ValidationError,
} from "./server/errors";
import { errorResponse } from "./server/lib/http";
import { computeEtag, ifNoneMatchMatches } from "./server/lib/etag";
import { devModeEmail, issueDevCookie, verifyAdmin } from "./admin/auth";
import { loadSettings } from "./server/services/settings";
import { csrfCookie, issueCsrfToken, validateCsrf } from "./admin/csrf";
import type { RequestLocals } from "./server/locals";

const PUBLIC_CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "If-None-Match",
  "Access-Control-Expose-Headers": "ETag, X-Knowledge-Revision, X-Request-Id",
  "Access-Control-Max-Age": "86400",
};

export const onRequest: MiddlewareHandler = async (context, next) => {
  const pathname = context.url.pathname;
  const isApi = pathname === "/api/v1" || pathname.startsWith("/api/v1/");
  const isAdminPage = !isApi && (pathname === "/admin" || pathname.startsWith("/admin/"));
  // Canonical pages live at their trailing-slash URL; redirect non-slash page
  // requests so Search Console doesn't count them as "alternative page with
  // proper canonical tag" duplicates. Assets (files with extensions) and the
  // API/admin routes are left alone.
  if (!isApi && !isAdminPage && pathname !== "/" && !pathname.endsWith("/") && !pathname.includes(".")) {
    const target = new URL(`${pathname}/`, context.url.origin);
    target.search = context.url.search;
    return Response.redirect(target.href, 308);
  }
  const requestId = crypto.randomUUID();
  // Astro.locals is the adapter-provided bag; this is the shared contract.
  const locals = context.locals as RequestLocals;
  locals.requestId = requestId;
  const env = testRuntimeEnv(locals) ?? await workerBindings();
  // Every public page can use the cached adapter too; the client opens lazily
  // only when that page actually asks for the catalogue.
  const state: { handle: DbHandle | null } = { handle: null };
  locals.getKnowledgeDb = async () => {
    if (!env.HYPERDRIVE) throw new DatabaseUnavailableError();
    if (!state.handle) state.handle = await openDatabase(env.HYPERDRIVE);
    return state.handle.db;
  };

  try {
  if (!isApi && !isAdminPage) {
    // Built files (robots.txt, sitemap.xml) need no settings and stay up during maintenance.
    if (pathname === "/robots.txt" || pathname === "/sitemap.xml") return await next();
    const settings = await loadSettings(locals.getKnowledgeDb);
    locals.settings = settings;
    if (settings.maintenanceMode) return await next("/maintenance");
    return await next();
  }

  if (isAdminPage) {
    if (context.request.method !== "GET" && context.request.method !== "HEAD") return next();
    // Local dev only: sign a plain browser in with a signed HttpOnly cookie.
    // Production never sets ADMIN_DEV_MODE, so this branch cannot fire there.
    const devEmail = devModeEmail(env);
    const devSecret = env.ADMIN_DEV_CSRF_SECRET?.trim();
    const hasCredential = context.request.headers.get("X-Norstar-Dev-Admin") !== null
      || context.request.headers.get("Cf-Access-Jwt-Assertion") !== null
      || context.request.headers.get("authorization") !== null;
    let devCookie: string | null = null;
    if (devEmail && devSecret && !hasCredential) {
      locals.adminEmail = devEmail;
      devCookie = await issueDevCookie(devEmail, devSecret, context.url);
    } else try {
      locals.adminEmail = await verifyAdmin(context.request, env);
    } catch (error) {
      if (error instanceof AuthError) {
        return new Response(`401 Unauthorized: ${error.message}`, {
          status: 401,
          headers: { "Content-Type": "text/plain; charset=utf-8", "X-Request-Id": requestId },
        });
      }
      throw error;
    }
    // Admin pages receive the double-submit token both ways: locals for the
    // hidden/meta field and the SameSite=Strict HttpOnly cookie.
    const token = issueCsrfToken();
    locals.adminCsrfToken = token;
    const response = await next();
    const headers = new Headers(response.headers);
    headers.append("Set-Cookie", csrfCookie(token, context.url));
    if (devCookie) headers.append("Set-Cookie", devCookie);
    headers.set("X-Request-Id", requestId);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }

  const isAdminApi = pathname.startsWith("/api/v1/admin");
  const method = context.request.method;

  if (method === "OPTIONS") {
    const headers = new Headers({
      "X-Request-Id": requestId,
      Allow: isAdminApi ? "GET, POST, PATCH, OPTIONS" : "GET, HEAD, OPTIONS",
    });
    if (!isAdminApi) applyPublicCors(headers);
    return new Response(null, { status: 204, headers });
  }

  // One pg client per request, opened lazily so authentication always runs
  // before acquisition; closed exactly once via waitUntil or awaited close.
  try {
    if (isAdminApi) {
      locals.adminEmail = await verifyAdmin(context.request, env);
      const safe = method === "GET" || method === "HEAD";
      if (!safe) validateCsrf(context.request);
    }

    const issueCsrf = isAdminApi && pathname === "/api/v1/admin/csrf"
      && (method === "GET" || method === "HEAD");
    if (issueCsrf) locals.adminCsrfToken = issueCsrfToken();

    const response = await next();
    return await finalizeResponse(context, locals, response, requestId, isAdminApi, issueCsrf);
  } catch (error) {
    const envelope = toErrorResponse(error, requestId);
    if (!isAdminApi && (method === "GET" || method === "HEAD")) applyPublicCors(envelope.headers);
    if (method === "HEAD") return new Response(null, { status: envelope.status, headers: envelope.headers });
    return envelope;
  }
  } finally {
    if (state.handle) {
      const closing = state.handle.client.end();
      const ctx = executionContext(locals);
      if (ctx?.waitUntil) ctx.waitUntil(closing);
      else await closing;
    }
  }
};

async function finalizeResponse(
  context: APIContext, locals: RequestLocals, response: Response, requestId: string, isAdminApi: boolean, issuedCsrf: boolean,
): Promise<Response> {
  const method = context.request.method;
  const headers = new Headers(response.headers);
  headers.set("X-Request-Id", requestId);
  if (issuedCsrf && locals.adminCsrfToken) {
    headers.append("Set-Cookie", csrfCookie(locals.adminCsrfToken, context.url));
  }

  const publicRead = !isAdminApi && (method === "GET" || method === "HEAD");
  if (publicRead) {
    applyPublicCors(headers);
    if (response.status === 200) {
      const revision = headers.get("X-Knowledge-Revision");
      if (revision !== null) {
        const body = await response.text();
        const etag = await computeEtag(revision, context.url.pathname, context.url.search.slice(1), body);
        headers.set("ETag", etag);
        headers.set("Content-Type", "application/json");
        headers.delete("Content-Length");
        if (ifNoneMatchMatches(context.request.headers.get("If-None-Match"), etag)) {
          return new Response(null, { status: 304, headers });
        }
        if (method === "HEAD") return new Response(null, { status: 200, headers });
        return new Response(body, { status: 200, headers });
      }
    }
  }
  if (method === "HEAD") {
    headers.delete("Content-Length");
    return new Response(null, { status: response.status, statusText: response.statusText, headers });
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function applyPublicCors(headers: Headers): void {
  for (const [name, value] of Object.entries(PUBLIC_CORS)) headers.set(name, value);
}

/** Uniform error envelope; no SQL text or stack traces ever leave the worker. */
function toErrorResponse(error: unknown, requestId: string): Response {
  if (error instanceof ValidationError) return errorResponse(requestId, 400, "VALIDATION_ERROR", error.message, error.issues);
  if (error instanceof AuthError) return errorResponse(requestId, 401, "UNAUTHORIZED", error.message);
  if (error instanceof CsrfError) return errorResponse(requestId, 403, "CSRF_FAILED", error.message);
  if (error instanceof NotFoundError) return errorResponse(requestId, 404, "NOT_FOUND", error.message);
  if (error instanceof ConflictError) return errorResponse(requestId, 409, "CONFLICT", error.message, error.details);
  if (error instanceof BusinessRuleError) return errorResponse(requestId, 422, "BUSINESS_RULE", error.message, error.details);
  if (error instanceof DatabaseUnavailableError) return errorResponse(requestId, 503, "DATABASE_UNAVAILABLE", error.message);
  console.error("unhandled api error:", error);
  return errorResponse(requestId, 500, "INTERNAL_ERROR", "an unexpected error occurred");
}
