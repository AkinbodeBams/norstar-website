import type { APIRoute } from "astro";

export const prerender = false;

/** Token is issued and set as the HttpOnly cookie by src/middleware.ts. */
export const GET: APIRoute = (context) =>
  new Response(
    JSON.stringify({ token: (context.locals as { adminCsrfToken?: string }).adminCsrfToken ?? "" }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
