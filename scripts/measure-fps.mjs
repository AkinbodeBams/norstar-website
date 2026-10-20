// Frame-rate pass for the continuous edition, in a HEADED browser (real vsync, real GPU).
// Lets the page pick its own tier (detect-gpu + governor) unless ?tier is given, then wheels
// through the hero, the whole Meet story and Standards, recording rAF frame times.
// node scripts/measure-fps.mjs [base] [width] [height] [query]
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";

const [base = "http://127.0.0.1:4326", W = "1440", H = "900", query = ""] = process.argv.slice(2);
const width = +W, height = +H, mobile = width < 768;
const browser = await chromium.launch({ headless: false, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
await page.goto(`${base}/${query ? "?" + query : ""}`, { waitUntil: "load" });
await page.waitForTimeout(4000);
await page.evaluate(() => {
  window.__ft = [];
  let last = performance.now();
  const loop = (t) => { window.__ft.push(t - last); last = t; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
const end = await page.evaluate(() => document.querySelector("#product-range").getBoundingClientRect().top + scrollY);
await page.mouse.move(width / 2, height / 2);
// Wheel down at a steady reading pace (~1,200 px/s), as Lenis smooths it.
const t0 = Date.now();
if (mobile) {
  for (let y = 0; y < end; y += 60) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(50); }
} else {
  while ((await page.evaluate(() => scrollY)) < end - 5 && Date.now() - t0 < 180000) { await page.mouse.wheel(0, 120); await page.waitForTimeout(100); }
}
await page.waitForTimeout(1500);
const r = await page.evaluate(() => {
  const ft = window.__ft.slice(10).filter((d) => d > 0 && d < 1000);
  const sorted = [...ft].sort((a, b) => a - b);
  const avg = ft.reduce((a, b) => a + b, 0) / ft.length;
  return {
    frames: ft.length, avgMs: +avg.toFixed(2), fps: +(1000 / avg).toFixed(1),
    p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1), p99Ms: +sorted[Math.floor(sorted.length * 0.99)].toFixed(1),
    over33: ft.filter((d) => d > 33.4).length, over50: ft.filter((d) => d > 50).length,
    tier: document.documentElement.dataset.tier, why: document.documentElement.dataset.tierWhy, steps: document.documentElement.dataset.tierSteps ?? "", gpu: document.documentElement.dataset.gpu,
    atmosphere: !!document.querySelector(".atmosphere-canvas.is-in"),
  };
});
mkdirSync("artifacts/verification/continuous", { recursive: true });
const tag = `${width}${query ? "-" + query.replace(/[^a-z0-9]+/gi, "") : "-auto"}`;
writeFileSync(`artifacts/verification/continuous/fps-${tag}.json`, JSON.stringify(r, null, 2));
console.log(tag, JSON.stringify(r));
await browser.close();
