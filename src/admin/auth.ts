import { createRemoteJWKSet, jwtVerify } from "jose";
import { AuthError } from "../server/errors";
import { timingSafeEqual, isLocalHost } from "./csrf";

/** Environment shape used by admin verification (subset of worker env). */
export interface AdminEnv {
  TEAM_DOMAIN?: string;
  POLICY_AUD?: string;
  ADMIN_ALLOWED_EMAILS?: string;
  ADMIN_DEV_MODE?: string;
  ADMIN_DEV_EMAIL?: string;
  ADMIN_DEV_CSRF_SECRET?: string;
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function remoteJwks(teamDomain: string): ReturnType<typeof createRemoteJWKSet> {
  const cached = jwksCache.get(teamDomain);
  if (cached) return cached;
  // Cloudflare Access public keys (see Cloudflare One "Validate JWTs").
  const jwks = createRemoteJWKSet(new URL(`${teamDomain}/cdn-cgi/access/certs`));
  jwksCache.set(teamDomain, jwks);
  return jwks;
}

export const DEV_COOKIE = "norstar_admin_dev";

/** Allow-listed dev identity, or null when local dev auth is disabled. */
export function devModeEmail(env: AdminEnv): string | null {
  const devEmail = env.ADMIN_DEV_EMAIL?.trim().toLowerCase() ?? "";
  if (env.ADMIN_DEV_MODE !== "true" || !devEmail) return null;
  return allowedEmails(env).includes(devEmail) ? devEmail : null;
}

async function signDevEmail(email: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`norstar-dev:${email}`));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Signed HttpOnly cookie used by the local dev browser sign-in. */
export async function issueDevCookie(email: string, secret: string, url: URL): Promise<string> {
  const signature = await signDevEmail(email, secret);
  const parts = [
    `${DEV_COOKIE}=${email}.${signature}`,
    "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=28800",
  ];
  if (!isLocalHost(url)) parts.push("Secure");
  return parts.join("; ");
}

async function readDevCookie(request: Request, env: AdminEnv): Promise<string | null> {
  const devEmail = devModeEmail(env);
  const secret = env.ADMIN_DEV_CSRF_SECRET?.trim();
  if (!devEmail || !secret) return null;
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== DEV_COOKIE) continue;
    const value = rest.join("=");
    const separator = value.lastIndexOf(".");
    if (separator < 1) return null;
    const email = value.slice(0, separator);
    if (email.toLowerCase() !== devEmail) return null;
    const expected = await signDevEmail(devEmail, secret);
    return timingSafeEqual(value.slice(separator + 1), expected) ? devEmail : null;
  }
  return null;
}

export function allowedEmails(env: AdminEnv): string[] {
  return (env.ADMIN_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);
}

/**
 * Verifies the admin caller and returns the verified email (the actor).
 *
 * Prefer the `Cf-Access-Jwt-Assertion` header (Cloudflare Access JWT verified
 * against `${TEAM_DOMAIN}/cdn-cgi/access/certs` with issuer TEAM_DOMAIN and
 * audience POLICY_AUD). The verified email must appear in
 * ADMIN_ALLOWED_EMAILS; empty configuration fails closed.
 *
 * Local-only test path: when `ADMIN_DEV_MODE === "true"` and `ADMIN_DEV_EMAIL`
 * is allow-listed, a request whose `X-Norstar-Dev-Admin` header is exactly
 * equal to that email is accepted. When the variables are unset this path is
 * impossible.
 */
export async function verifyAdmin(request: Request, env: AdminEnv): Promise<string> {
  const allow = allowedEmails(env);

  // Local-only development path; requires explicit opt-in via variables.
  const devEmail = env.ADMIN_DEV_EMAIL?.trim().toLowerCase() ?? "";
  if (env.ADMIN_DEV_MODE === "true" && devEmail && allow.includes(devEmail)) {
    const devHeader = request.headers.get("X-Norstar-Dev-Admin");
    if (devHeader !== null) {
      if (devHeader === env.ADMIN_DEV_EMAIL) return devEmail;
      throw new AuthError("development admin credentials do not match ADMIN_DEV_EMAIL");
    }
    // A browser signed in through the middleware's signed dev cookie.
    const cookieEmail = await readDevCookie(request, env);
    if (cookieEmail) return cookieEmail;
  }

  const teamDomain = env.TEAM_DOMAIN?.trim() ?? "";
  const audience = env.POLICY_AUD?.trim() ?? "";
  if (!teamDomain || !audience) {
    throw new AuthError("admin access is not configured; refusing all logins");
  }

  const headerToken = request.headers.get("Cf-Access-Jwt-Assertion");
  const bearer = request.headers.get("authorization");
  const token = headerToken ?? (bearer?.startsWith("Bearer ") ? bearer.slice(7) : "");
  if (!token) throw new AuthError("a valid Cloudflare Access credential is required");

  let email = "";
  try {
    const { payload } = await jwtVerify(token, remoteJwks(teamDomain), { issuer: teamDomain, audience });
    email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  } catch {
    throw new AuthError("the Cloudflare Access credential could not be verified");
  }
  if (!email) throw new AuthError("the Access credential carries no verified email");
  if (!allow.includes(email)) throw new AuthError("this email is not an allowed administrator");
  return email;
}
