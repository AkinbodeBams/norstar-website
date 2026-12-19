import { knowledgeService, readRoute, methodNotAllowed } from "../../../../server/lib/route";
import { parseQuery } from "../../../../server/lib/http";
import { productsQuerySchema } from "../../../../server/dto/query";

export const prerender = false;

export const GET = readRoute(async (context, db) => {
  const query = parseQuery(productsQuerySchema, context.url);
  return knowledgeService.listProducts(db, {
    category: query.category, grade: query.grade, size: query.size, status: query.status,
  });
});
export const HEAD = GET;
export const ALL = methodNotAllowed;
