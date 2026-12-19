// Request-time catalogue loader. The Worker caches one database snapshot for at
// most 60 seconds, keeps the last good copy for outages, and falls back to the
// committed catalogue before a first successful read.
import { KnowledgeService } from "../server/services/knowledgeService";
import { KnowledgeDao } from "../server/dao/knowledgeDao";
import { getDatabase } from "../server/db/client";
import { fallbackKnowledge, knowledgeFromDtos, type SiteKnowledge } from "./site";
import { testRuntimeEnv, workerBindings } from "../server/runtime";

const TTL_MS = 60_000;

interface CachedKnowledge {
  knowledge: SiteKnowledge;
  loadedAt: number;
}

let lastGood: CachedKnowledge | undefined;

export interface LoadKnowledgeOptions {
  /** Injectable for tests; the live cache uses wall-clock time. */
  now?: () => number;
  ttlMs?: number;
}

export async function loadSiteKnowledge(
  locals: unknown,
  options: LoadKnowledgeOptions = {},
): Promise<SiteKnowledge> {
  const env = testRuntimeEnv(locals) ?? await workerBindings();
  const envTtl = Number(env?.KNOWLEDGE_CACHE_TTL_MS);
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? (Number.isFinite(envTtl) && envTtl >= 0 ? envTtl : TTL_MS);
  const cached = lastGood;
  if (cached && now() - cached.loadedAt <= ttlMs) {
    return { ...cached.knowledge, source: "database" };
  }
  try {
    const db = await getDatabase(locals);
    const service = new KnowledgeService(new KnowledgeDao());
    const catalogue = await service.catalogueData(db);
    const knowledge = knowledgeFromDtos(catalogue);
    lastGood = { knowledge, loadedAt: now() };
    return knowledge;
  } catch (error) {
    console.error("knowledge catalogue unavailable:", error instanceof Error ? error.message : error);
    if (cached) return { ...cached.knowledge, source: "last-good" };
    return fallbackKnowledge();
  }
}

export function clearKnowledgeCache(): void {
  lastGood = undefined;
}
