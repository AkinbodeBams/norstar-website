import { adminPatchRoute, methodNotAllowed } from "../../../../../server/lib/route";

export const prerender = false;

export const PATCH = adminPatchRoute("product");
export const ALL = methodNotAllowed;
