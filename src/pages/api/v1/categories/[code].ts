import { knowledgeService, readRoute, methodNotAllowed, pathCode } from "../../../../server/lib/route";
import { parseQuery } from "../../../../server/lib/http";
import { listQuerySchema } from "../../../../server/dto/query";

export const prerender = false;

export const GET = readRoute(async (context, db) => {
  const { status } = parseQuery(listQuerySchema, context.url);
  return knowledgeService.getCategory(db, pathCode(context), status);
});
export const HEAD = GET;
export const ALL = methodNotAllowed;
