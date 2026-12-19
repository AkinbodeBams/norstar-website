/**
 * ETag for read responses: a strong SHA-256 hash of the knowledge revision,
 * the representation (path + query) and the body.
 */
export async function computeEtag(revision: string | number, path: string, query: string, body: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${revision}|${path}|${query}|${body}`),
  );
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `"${hex}"`;
}

/** If-None-Match for GET/HEAD uses weak comparison; `*` matches any entity. */
export function ifNoneMatchMatches(header: string | null, etag: string): boolean {
  if (!header) return false;
  const target = etag.startsWith("W/") ? etag.slice(2) : etag;
  return header.split(",").map((value) => value.trim()).some((value) => {
    if (value === "*") return true;
    const candidate = value.startsWith("W/") ? value.slice(2) : value;
    return candidate === target;
  });
}
