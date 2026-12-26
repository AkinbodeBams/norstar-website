import type { APIRoute } from "astro";
import { getDatabase } from "../../../../server/db/client";
import { blogInput, blogQuery } from "../../../../server/dto/blog";
import { jsonResponse, parseJson, parseQuery, readJsonBody } from "../../../../server/lib/http";
import { createPost, listPosts } from "../../../../server/services/blogService";

export const prerender = false;

/** Authentication and CSRF are enforced by src/middleware.ts for /api/v1/admin. */
export const GET: APIRoute = async ({ url, locals }) =>
  jsonResponse(await listPosts(await getDatabase(locals), parseQuery(blogQuery, url)));

export const POST: APIRoute = async ({ request, locals }) => {
  const input = parseJson(blogInput, await readJsonBody(request));
  return jsonResponse(await createPost(await getDatabase(locals), input), { status: 201 });
};
