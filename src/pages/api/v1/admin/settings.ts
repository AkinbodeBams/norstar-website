import type { APIRoute } from "astro";
import { getDatabase } from "../../../../server/db/client";
import { settingsInput } from "../../../../server/dto/settings";
import { jsonResponse, parseJson, readJsonBody } from "../../../../server/lib/http";
import type { RequestLocals } from "../../../../server/locals";
import { readSettings, saveSettings } from "../../../../server/services/settings";

export const prerender = false;

/** Admin sign-in and CSRF are enforced by src/middleware.ts. */
export const GET: APIRoute = async ({ locals }) => jsonResponse(await readSettings(await getDatabase(locals)));

export const PUT: APIRoute = async ({ request, locals }) => {
  const input = parseJson(settingsInput, await readJsonBody(request));
  return jsonResponse(await saveSettings(await getDatabase(locals), input, (locals as RequestLocals).adminEmail ?? ""));
};
