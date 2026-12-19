import { knowledgeService, readRoute, methodNotAllowed } from "../../../server/lib/route";
import { parseQuery } from "../../../server/lib/http";
import { changesQuerySchema } from "../../../server/dto/query";

export const prerender = false;

export const GET = readRoute(async (context, db) => {
  const { since, limit } = parseQuery(changesQuerySchema, context.url);
  return knowledgeService.changes(db, since, limit);
});
export const HEAD = GET;
export const ALL = methodNotAllowed;
