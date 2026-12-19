import { knowledgeService, readRoute, methodNotAllowed } from "../../../server/lib/route";

export const prerender = false;

export const GET = readRoute(async (_context, db) => knowledgeService.health(db));
export const HEAD = GET;
export const ALL = methodNotAllowed;
