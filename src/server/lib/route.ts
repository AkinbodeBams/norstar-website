import type { APIContext, APIRoute } from "astro";
import { KnowledgeDao } from "../dao/knowledgeDao";
import { KnowledgeService } from "../services/knowledgeService";
import { getDatabase, type KnowledgeDatabase } from "../db/client";
import { errorResponse, jsonResponse, parseJson, readJsonBody } from "./http";
import { adminCreateSchemas, adminPatchSchemas, type AdminEntityType } from "../dto/admin";
import { AuthError, ValidationError } from "../errors";
import type { RequestLocals } from "../locals";

export const knowledgeService = new KnowledgeService(new KnowledgeDao());

/** Wraps a read handler: acquires the request database and stamps the revision. */
export function readRoute<T extends object>(
  work: (context: APIContext, db: KnowledgeDatabase) => Promise<{ revision: number } & T>,
): APIRoute {
  return async (context) => {
    const db = await getDatabase(context.locals);
    const result = await work(context, db);
    return jsonResponse(result, { revision: result.revision });
  };
}

export function requestIdOf(context: APIContext): string {
  return (context.locals as RequestLocals).requestId ?? "";
}

export const methodNotAllowed: APIRoute = (context) =>
  errorResponse(requestIdOf(context), 405, "METHOD_NOT_ALLOWED", `${context.request.method} is not supported for this resource`);

export const notFound: APIRoute = (context) =>
  errorResponse(requestIdOf(context), 404, "NOT_FOUND", `${context.request.method} ${context.url.pathname} does not exist`);

export function pathCode(context: APIContext): string {
  return typeof context.params.code === "string" ? context.params.code : "";
}

/** Middleware verified the admin before this point; never a constant actor. */
function actorOf(context: APIContext): string {
  const email = (context.locals as RequestLocals).adminEmail;
  if (!email) throw new AuthError();
  return email;
}

export function adminCreateRoute(type: AdminEntityType): APIRoute {
  return async (context) => {
    const input = parseJson(adminCreateSchemas[type], await readJsonBody(context.request));
    const db = await getDatabase(context.locals);
    const result = await knowledgeService.create(db, type, input, actorOf(context));
    return jsonResponse(result, { status: 201, revision: result.revision });
  };
}

export function adminPatchRoute(type: AdminEntityType): APIRoute {
  return async (context) => {
    const raw = await readJsonBody(context.request);
    if (raw && typeof raw === "object" && "code" in raw) {
      throw new ValidationError("code is immutable; omit it from PATCH");
    }
    const input = parseJson(adminPatchSchemas[type], raw);
    const db = await getDatabase(context.locals);
    const result = await knowledgeService.patch(db, type, pathCode(context), input, actorOf(context));
    return jsonResponse(result, { revision: result.revision });
  };
}
