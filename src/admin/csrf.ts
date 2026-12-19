import { CsrfError } from "../server/errors";

export const CSRF_COOKIE = "norstar_admin_csrf";
export const CSRF_HEADER = "X-Norstar-Csrf";

/** Fresh 256-bit token per issuance (per page load / per csrf endpoint call). */
export function issueCsrfToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function isLocalHost(url: URL): boolean {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
}

/** SameSite=Strict HttpOnly cookie; Secure outside localhost. */
export function csrfCookie(token: string, url: URL): string {
  const parts = [
    `${CSRF_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=28800",
  ];
  if (!isLocalHost(url)) parts.push("Secure");
  return parts.join("; ");
}

export function readCsrfCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === CSRF_COOKIE) return rest.join("=");
  }
  return null;
}

/** Constant-time comparison; lengths are compared without leaking content. */
export function timingSafeEqual(a: string, b: string): boolean {
  const aa = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  let diff = aa.length ^ bb.length;
  const length = Math.max(aa.length, bb.length);
  for (let i = 0; i < length; i++) diff |= (aa[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

/**
 * Double-submit check for unsafe admin writes: the `X-Norstar-Csrf` header
 * must match the HttpOnly cookie, and a supplied Origin must be same-origin.
 */
export function validateCsrf(request: Request): void {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    throw new CsrfError("request origin does not match");
  }
  const cookie = readCsrfCookie(request);
  const header = request.headers.get(CSRF_HEADER);
  if (!cookie || !header || !timingSafeEqual(cookie, header)) {
    throw new CsrfError("missing or invalid CSRF token");
  }
}
