import { knowledgeService, readRoute, methodNotAllowed } from "../../../../server/lib/route";
import { parseQuery } from "../../../../server/lib/http";
import { changesQuerySchema } from "../../../../server/dto/query";

export const prerender = false;

/** Admin history: same change log as /changes but including the actor. */
export const GET = readRoute(async (context, db) => {
  const { since, limit } = parseQuery(changesQuerySchema, context.url);
  return knowledgeService.listHistory(db, since, limit);
});
export const HEAD = GET;
export const ALL = methodNotAllowed;
