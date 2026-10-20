// Continuous-3D captures: scrolls the Meet story (and a few page points) to given progress
// values on a real GPU (ANGLE/D3D11) and saves screenshots.
// node scripts/shoot-continuous.mjs [base] [width] [height] [tier] [outDir] [query]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const [base = "http://127.0.0.1:4327", W = "1440", H = "900", tier = "high", out = "artifacts/verification/continuous", query = ""] = process.argv.slice(2);
const width = +W, height = +H;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const mobile = width < 768;
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
const logs = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
const url = `${base}/?tier=${tier}${query ? "&" + query : ""}`;
await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(2500);

const tag = `${width}-${tier}${query ? "-" + query.replace(/[^a-z0-9]+/gi, "") : ""}`;
const shots = [];
async function shot(name) {
  const file = `${out}/${tag}-${name}.png`;
  await page.screenshot({ path: file });
  shots.push(file);
}
async function scrollTo(y, settle = 2600) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  await page.waitForTimeout(settle);
}
const storyAt = (p) => page.evaluate((pp) => {
  const t = document.querySelector(".story-track");
  const top = t.getBoundingClientRect().top + scrollY;
  return top + pp * (t.offsetHeight - innerHeight);
}, p);

await shot("hero");
// Walk in, so the story view loads as a visitor would reach it.
for (const y of [0.5, 1].map((k) => k * height)) await scrollTo(y, 800);
await page.waitForFunction(() => document.querySelector("[data-story]")?.dataset.live === "true" || document.documentElement.dataset.tier === "static", null, { timeout: 60000 }).catch(() => logs.push("story never went live"));
const beats = (process.env.BEATS ?? "0,0.05,0.1,0.17,0.3,0.38,0.46,0.53,0.63,0.72,0.79,0.86,0.93,1").split(",").map(Number);
for (const p of beats) {
  // Approach each point gradually (in 6 steps), as a reader would, then let the camera settle.
  const target = await storyAt(p);
  const from = await page.evaluate(() => scrollY);
  for (let i = 1; i <= 6; i++) await scrollTo(from + ((target - from) * i) / 6, 120);
  await page.waitForTimeout(2600);
  await shot(`story-${String(p).padEnd(4, "0")}`);
}
// The gap into Standards, and Standards pinned.
const proof = await page.evaluate(() => { const s = document.querySelector("#standards"); return s.getBoundingClientRect().top + scrollY; });
for (const [name, y] of [["gap-50", proof - height * 0.5], ["standards-0", proof], ["standards-2", proof + height * 2]]) { await scrollTo(y); await shot(name); }
const state = await page.evaluate(() => ({ tier: document.documentElement.dataset.tier, why: document.documentElement.dataset.tierWhy, steps: document.documentElement.dataset.tierSteps ?? "", gpu: document.documentElement.dataset.gpu }));
writeFileSync(`${out}/${tag}-log.json`, JSON.stringify({ url, state, logs, shots }, null, 2));
console.log(JSON.stringify({ state, logs: logs.slice(0, 20), n: shots.length }, null, 1));
await browser.close();
