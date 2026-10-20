// Frame times through the Meet story, binned by story progress (headed, real GPU, own tier).
// node scripts/fps-by-beat.mjs [base] [width] [height] [query]
import { chromium } from "playwright";
const [base = "http://127.0.0.1:4326", W = "1440", H = "900", query = ""] = process.argv.slice(2);
const browser = await chromium.launch({ headless: false, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const page = await browser.newPage({ viewport: { width: +W, height: +H } });
await page.goto(`${base}/${query ? "?" + query : ""}`, { waitUntil: "load" });
await page.waitForTimeout(4000);
const [top, len] = await page.evaluate(() => { const t = document.querySelector(".story-track"); return [t.getBoundingClientRect().top + scrollY, t.offsetHeight - innerHeight]; });
await page.evaluate(() => {
  window.__lt = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.duration), scrollY, document.documentElement.dataset.tierSteps ?? ""]); }).observe({ type: "longtask", buffered: false });
});
await page.evaluate(() => { window.__ft = []; let last = performance.now(); const loop = (t) => { window.__ft.push([t - last, scrollY]); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
await page.mouse.move(+W / 2, +H / 2);
while ((await page.evaluate(() => scrollY)) < top + len) { await page.mouse.wheel(0, 120); await page.waitForTimeout(100); }
const ft = await page.evaluate(() => window.__ft.slice(10));
const bins = {};
for (const [dt, y] of ft) { const p = Math.floor(Math.max(0, Math.min(0.999, (y - top) / len)) * 20) / 20; (bins[p] ??= []).push(dt); }
for (const [p, a] of Object.entries(bins).sort((x, y) => +x[0] - +y[0])) { const s = [...a].sort((x, y) => x - y); console.log(p, "fps", (1000 / (a.reduce((x, y) => x + y, 0) / a.length)).toFixed(1), "p95", s[Math.floor(s.length * 0.95)].toFixed(1), "max", s[s.length - 1].toFixed(0)); }
for (const [d, y, st] of await page.evaluate(() => window.__lt)) if (d > 150) console.log("longtask", d, "ms at p", ((y - top) / len).toFixed(3), "steps", st);
console.log("tier", await page.evaluate(() => document.documentElement.dataset.tier + " " + (document.documentElement.dataset.tierSteps ?? "")));
await browser.close();
