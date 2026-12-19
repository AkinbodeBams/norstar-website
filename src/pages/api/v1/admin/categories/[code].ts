import { adminPatchRoute, methodNotAllowed } from "../../../../../server/lib/route";

export const prerender = false;

export const PATCH = adminPatchRoute("category");
export const ALL = methodNotAllowed;
