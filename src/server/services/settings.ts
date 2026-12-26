import { eq } from "drizzle-orm";
import type { KnowledgeDatabase } from "../db/client";
import { siteSettings } from "../db/schema";
import { defaultSettings, settingsInput, type Settings } from "../dto/settings";

const TTL_MS = 30_000;
let cache: { at: number; value: Settings } | null = null;

export async function readSettings(db: KnowledgeDatabase): Promise<Settings> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
  const parsed = settingsInput.strip().safeParse({ ...defaultSettings, ...row?.data });
  return parsed.success ? parsed.data : defaultSettings;
}

/** For public pages: cached briefly, and never fails a page. */
export async function loadSettings(getDb: () => Promise<KnowledgeDatabase>): Promise<Settings> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
  let value = cache?.value ?? defaultSettings;
  try {
    value = await readSettings(await getDb());
  } catch (error) {
    console.error("settings unavailable:", error);
  }
  cache = { at: Date.now(), value };
  return value;
}

export async function saveSettings(db: KnowledgeDatabase, data: Settings, updatedBy: string) {
  const row = { data, updatedBy, updatedAt: new Date() };
  await db.insert(siteSettings).values({ id: 1, ...row }).onConflictDoUpdate({ target: siteSettings.id, set: row });
  cache = { at: Date.now(), value: data };
  return data;
}
