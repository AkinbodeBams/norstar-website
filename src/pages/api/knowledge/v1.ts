// Public knowledge document. Its catalogue fields are the same shape consumed
// by the website; page copy and other content stay outside PostgreSQL.
import type { APIRoute } from "astro";
import { loadSiteKnowledge } from "../../../knowledge/loader";

async function etagFor(revision: number, url: URL, body: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${revision}|${url.pathname}${url.search}|${body}`));
  return `"${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}"`;
}

export const prerender = false;

export const GET: APIRoute = async ({ locals, request }) => {
  const knowledge = await loadSiteKnowledge(locals);
  const { source: _source, ...body } = knowledge;
  const json = JSON.stringify(body);
  const etag = await etagFor(knowledge.revision, new URL(request.url), json);
  const match = request.headers.get("If-None-Match")
    ?.split(",")
    .map((value) => value.trim())
    .some((value) => value === "*" || value === etag || value === `W/${etag}`) ?? false;
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=60",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "ETag, X-Knowledge-Revision",
    ETag: etag,
    "X-Knowledge-Revision": String(knowledge.revision),
  };
  if (match) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : json, { status: 200, headers });
};

export const HEAD: APIRoute = GET;
