import { defineConfig } from "astro/config";
import node from "@astrojs/node";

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
  redirects: { "/light": "/", "/light/epc": "/epc", "/light/products/[id]": "/products/[id]" },
  adapter: node({ mode: "standalone", bodySizeLimit: 16384 }),
  security: {
    allowedDomains: [{ hostname: "localhost" }, { hostname: "127.0.0.1" }],
  },
  devToolbar: { enabled: false },
  vite: {
    build: { sourcemap: true },
    server: { allowedHosts: ["nutlike-overtone-mammary.ngrok-free.dev"] },
  },
});
