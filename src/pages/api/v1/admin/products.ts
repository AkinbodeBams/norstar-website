import { adminCreateRoute, methodNotAllowed } from "../../../../server/lib/route";

export const prerender = false;

export const POST = adminCreateRoute("product");
export const ALL = methodNotAllowed;
