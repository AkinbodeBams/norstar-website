import { adminCreateRoute, methodNotAllowed } from "../../../../server/lib/route";

export const prerender = false;

export const POST = adminCreateRoute("category");
export const ALL = methodNotAllowed;
