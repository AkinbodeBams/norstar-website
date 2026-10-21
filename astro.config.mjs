import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

const siteUrl = process.env.SITE_URL;
if (siteUrl) {
  const url = new URL(siteUrl);
  if (url.protocol !== "https:" || url.username || url.password || ![url.origin, `${url.origin}/`].includes(siteUrl)) {
    throw new Error("SITE_URL must be an HTTPS origin with no credentials, path, query, or fragment.");
  }
}

export default defineConfig({
  ...(siteUrl ? { site: siteUrl } : {}),
  output: "static",
  // The light theme was retired (dark only); old /light/ links land on the same page.
  redirects: { "/light": "/", "/light/epc": "/our-solutions/", "/light/products/[id]": "/products/[id]", "/epc": "/our-solutions/" },
  adapter: cloudflare({ imageService: "passthrough", prerenderEnvironment: "node" }),
  security: {
    allowedDomains: [{ hostname: "localhost" }, { hostname: "127.0.0.1" }, { hostname: "norstar-blockforge.galaxysailor.workers.dev" }, { hostname: "norstar-mobile-preview.galaxysailor.workers.dev" }, { hostname: "norstar-continuous-3d.galaxysailor.workers.dev" }],
  },
  devToolbar: { enabled: false },
  vite: {
    build: { sourcemap: true },
    server: { allowedHosts: ["nutlike-overtone-mammary.ngrok-free.dev"] },
  },
});
