import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { clearKnowledgeCache, loadSiteKnowledge } from "../src/knowledge/loader";
import { openDatabase } from "../src/server/db/client";
import { KnowledgeService } from "../src/server/services/knowledgeService";
import { KnowledgeDao } from "../src/server/dao/knowledgeDao";
import { DATABASE_URL, freshDatabase } from "./product-api.harness";

const service = new KnowledgeService(new KnowledgeDao());

beforeAll(async () => {
  await freshDatabase();
});

afterAll(async () => {
  const handle = await openDatabase({ connectionString: DATABASE_URL });
  try {
    await service.patch(handle.db, "grade", "industrial", { version: 2, name: "Industrial Grade" }, "test");
  } finally {
    await handle.client.end();
  }
});

describe("cached website knowledge loader", () => {
  it("keeps a 60-second snapshot and refreshes it after expiry", async () => {
    clearKnowledgeCache();
    const handle = await openDatabase({ connectionString: DATABASE_URL });
    let now = 10_000;
    const locals = { getKnowledgeDb: async () => handle.db };
    try {
      const before = await loadSiteKnowledge(locals, { now: () => now, ttlMs: 60_000 });
      expect(before.source).toBe("database");
      expect(before.products.find((product) => product.id === "stone-dust-9inch")?.name).toBe("Industrial Grade Block");

      await service.patch(handle.db, "grade", "industrial", { version: 1, name: "Premium Grade" }, "test");
      const cached = await loadSiteKnowledge(locals, { now: () => now, ttlMs: 60_000 });
      expect(cached.source).toBe("database");
      expect(cached.products.find((product) => product.id === "stone-dust-9inch")?.name).toBe("Industrial Grade Block");

      now += 60_001;
      const refreshed = await loadSiteKnowledge(locals, { now: () => now, ttlMs: 60_000 });
      expect(refreshed.source).toBe("database");
      expect(refreshed.products.find((product) => product.id === "stone-dust-9inch")?.name).toBe("Premium Grade Block");
    } finally {
      await handle.client.end();
    }
  });

  it("returns the last good copy during an outage and the fallback before one", async () => {
    const handle = await openDatabase({ connectionString: DATABASE_URL });
    const locals = { getKnowledgeDb: async () => handle.db };
    let now = 80_000;
    try {
      await loadSiteKnowledge(locals, { now: () => now, ttlMs: 60_000 });
    } finally {
      await handle.client.end();
    }
    const outage = { getKnowledgeDb: async () => { throw new Error("down"); } };
    const stale = await loadSiteKnowledge(outage, { now: () => now + 60_001, ttlMs: 60_000 });
    expect(stale.source).toBe("last-good");
    expect(stale.products).toHaveLength(16);

    clearKnowledgeCache();
    const fallback = await loadSiteKnowledge(outage, { now: () => now, ttlMs: 60_000 });
    expect(fallback.source).toBe("fallback");
    expect(fallback.revision).toBe(0);
    expect(fallback.products).toHaveLength(16);
  });
});
