import type { AdminEnv } from "../admin/auth";
import type { HyperdriveBinding, KnowledgeDatabase } from "./db/client";

export interface RuntimeEnv extends AdminEnv {
  HYPERDRIVE?: HyperdriveBinding;
  KNOWLEDGE_CACHE_TTL_MS?: string;
  MEDIA?: {
    put(key: string, value: ArrayBuffer, options: { httpMetadata: { contentType: string; cacheControl: string } }): Promise<unknown>;
  };
}

/** Values src/middleware.ts installs on Astro.locals. */
export interface RequestLocals {
  requestId?: string;
  settings?: import("./dto/settings").Settings;
  /** Verified admin email (the actor recorded on writes). */
  adminEmail?: string;
  /** Double-submit CSRF token, mirrored in the HttpOnly cookie. */
  adminCsrfToken?: string;
  /** Lazy per-request database opener; closed exactly once per request. */
  getKnowledgeDb?: () => Promise<KnowledgeDatabase>;
  runtime?: {
    env?: RuntimeEnv;
    ctx?: { waitUntil(promise: Promise<unknown>): void };
  };
}
