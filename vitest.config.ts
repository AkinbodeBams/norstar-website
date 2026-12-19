import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      { find: /^cloudflare:workers$/, replacement: new URL("./test/cloudflare-workers.ts", import.meta.url).href },
    ],
  },
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Database-backed suites share one dedicated test database.
    fileParallelism: false,
  },
});
