import type { APIRoute } from "astro";
import { getDatabase } from "../../../../../server/db/client";
import { blogUpdate } from "../../../../../server/dto/blog";
import { jsonResponse, parseJson, readJsonBody } from "../../../../../server/lib/http";
import { deletePost, getPost, updatePost } from "../../../../../server/services/blogService";

export const prerender = false;

export const GET: APIRoute = async ({ params, locals }) =>
  jsonResponse(await getPost(await getDatabase(locals), params.id ?? ""));

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  const input = parseJson(blogUpdate, await readJsonBody(request));
  return jsonResponse(await updatePost(await getDatabase(locals), params.id ?? "", input));
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  await deletePost(await getDatabase(locals), params.id ?? "");
  return jsonResponse({ deleted: true });
};
