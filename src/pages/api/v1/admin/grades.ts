import { adminCreateRoute, methodNotAllowed } from "../../../../server/lib/route";

export const prerender = false;

export const POST = adminCreateRoute("grade");
export const ALL = methodNotAllowed;
