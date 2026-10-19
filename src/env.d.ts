// Runtime binding used by the Cloudflare-only, non-prerendered film endpoint.
declare module 'cloudflare:workers' {
  export const env: {
    ASSETS: { fetch(request: Request): Promise<Response> };
  };
}
