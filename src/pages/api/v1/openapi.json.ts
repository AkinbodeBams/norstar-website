import { openApiDocument } from "../../../server/openapi";
import { computeEtag, ifNoneMatchMatches } from "../../../server/lib/etag";
import { methodNotAllowed } from "../../../server/lib/route";

export const prerender = false;

const body = JSON.stringify(openApiDocument);

/** Documentation is revision-independent; its ETag hashes the document itself. */
async function respond(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const etag = await computeEtag("openapi", url.pathname, url.search.slice(1), body);
  const headers = new Headers({
    "Content-Type": "application/json",
    ETag: etag,
    "Cache-Control": "public, max-age=300",
  });
  if (ifNoneMatchMatches(request.headers.get("If-None-Match"), etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
}

export const GET = ({ request }: { request: Request }) => respond(request);
export const HEAD = GET;
export const ALL = methodNotAllowed;
