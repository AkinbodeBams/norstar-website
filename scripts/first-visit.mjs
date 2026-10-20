// First-visit scroll check, as a visitor feels it: fresh profile, visible browser, video.
// Wheels down steadily from the top and records every painted frame (rAF) with the scroll
// position, so stalls of any kind show up: main-thread work, GPU-process work (shader builds,
// uploads) and scroll that stops answering the wheel.
// node scripts/first-visit.mjs [base] [seconds]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const [base = "https://norstar-continuous-3d.galaxysailor.workers.dev", secs = "22"] = process.argv.slice(2);
const out = "artifacts/verification/first-visit";
mkdirSync(out, { recursive: true });
const args = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"];
// PROFILE_DIR: a persistent profile (second run = return visit with Chrome's caches warm).
const browser = process.env.PROFILE_DIR ? null : await chromium.launch({ headless: false, args });
const context = process.env.PROFILE_DIR
  ? await chromium.launchPersistentContext(process.env.PROFILE_DIR, { headless: false, args, viewport: { width: 1440, height: 900 } })
  : await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: out, size: { width: 960, height: 600 } } });
const page = await context.newPage();
const logs = [];
page.on("console", (m) => logs.push(`${m.type()}: ${m.text()}`.slice(0, 300)));
page.on("pageerror", (e) => logs.push(`pageerror: ${e}`));
await page.addInitScript(() => {
  window.__frames = []; window.__lt = [];
  const loop = (t) => { window.__frames.push([Math.round(t), Math.round(scrollY)]); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true });
});
await page.goto(base + "/", { waitUntil: "load" });
await page.waitForTimeout(+(process.env.WAIT ?? 1500)); // time on the hero before scrolling
await page.mouse.move(720, 450);
const t0 = await page.evaluate(() => performance.now());
const wheels = [];
const end = Date.now() + +secs * 1000;
while (Date.now() < end) { wheels.push(await page.evaluate(() => performance.now())); await page.mouse.wheel(0, 70); await page.waitForTimeout(80); }
await page.waitForTimeout(1000);
const r = await page.evaluate(() => {
  const s = document.querySelector(".story-track"), top = s.getBoundingClientRect().top + scrollY, len = s.offsetHeight - innerHeight;
  const marks = performance.getEntriesByType("mark").map((m) => [m.name, Math.round(m.startTime)]);
  return { frames: window.__frames, lt: window.__lt, top, len, marks, live: document.querySelector("[data-story]").dataset.live, tier: document.documentElement.dataset.tier };
});
// Paint gaps over 100 ms after scrolling began, with where the page was.
const gaps = [];
for (let i = 1; i < r.frames.length; i++) {
  const [t, y] = r.frames[i], [tp] = r.frames[i - 1];
  if (t > t0 && t - tp > 100) gaps.push({ at: tp, ms: t - tp, story: +((y - r.top) / r.len).toFixed(3), longTask: r.lt.some(([s, d]) => s < t && s + d > tp) });
}
// Scroll stuck: wheel input kept coming but scrollY did not move for > 400 ms.
const stuck = [];
let lastMove = t0, lastY = -1;
for (const [t, y] of r.frames) { if (t < t0) continue; if (y !== lastY) { if (t - lastMove > 400 && wheels.some((w) => w > lastMove && w < t)) stuck.push({ from: lastMove, ms: t - lastMove, story: +((lastY - r.top) / r.len).toFixed(3) }); lastMove = t; lastY = y; } }
const reach = r.frames.find(([t, y]) => t > t0 && y >= r.top);
const res = { reachedStoryAt: reach ? Math.round(reach[0]) : null, tier: r.tier, live: r.live, gaps, stuck, marks: r.marks.filter(([n]) => /story|stage|atmo|estate/.test(n)), errors: logs.filter((l) => /error|warn/i.test(l)).slice(0, 15), t0: Math.round(t0) };
writeFileSync(`${out}/report.json`, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res, null, 1).slice(0, 6000));
await context.close();
await browser?.close();
