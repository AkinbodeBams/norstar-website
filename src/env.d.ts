// Runtime binding used by the Cloudflare-only, non-prerendered film endpoint.
declare module 'cloudflare:workers' {
  export const env: Env & {
    ASSETS: { fetch(request: Request): Promise<Response> };
  };
}

interface Hyperdrive {
  /** PostgreSQL connection string for this request. */
  connectionString: string;
}

interface Env {
  HYPERDRIVE: Hyperdrive;
  /** Comma-separated Cloudflare Access emails allowed to use /admin. */
  ADMIN_ALLOWED_EMAILS?: string;
  /** Cloudflare Access team origin, for example https://team.cloudflareaccess.com. */
  TEAM_DOMAIN?: string;
  /** Access application audience for /admin and /api/v1/admin. */
  POLICY_AUD?: string;
  /** Local-development admin email; never set in production. */
  ADMIN_DEV_MODE?: string;
  ADMIN_DEV_EMAIL?: string;
  ADMIN_DEV_CSRF_SECRET?: string;
  /** Test-only cache TTL override; defaults to 60000 ms. */
  KNOWLEDGE_CACHE_TTL_MS?: string;
}
