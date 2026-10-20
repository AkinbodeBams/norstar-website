// Live-page check of the Meet story (labels, captions, scene together), as a visitor sees it.
// node scripts/story-live.mjs [base] [width] [height] [tier] [p1,p2,...]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const [base = "http://127.0.0.1:4326", W = "1440", H = "900", tier = "high", list = "0.25,0.43,0.58,0.69,0.76,0.86"] = process.argv.slice(2);
const width = +W, height = +H, mobile = width < 768;
const out = `artifacts/verification/estate/live-${tier}-${width}`;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(`${base}/?tier=${tier}`, { waitUntil: "load" });
const go = (p) => page.evaluate((pp) => { const t = document.querySelector(".story-track"), top = t.getBoundingClientRect().top + scrollY; window.scrollTo(0, top + pp * (t.offsetHeight - innerHeight)); }, p);
await go(0.02); await page.mouse.wheel(0, 10);
await page.waitForFunction(() => document.querySelector("[data-story]")?.dataset.live === "true", null, { timeout: 180000 });
for (const p of list.split(",").map(Number)) {
  await go(p); await page.waitForTimeout(2200);
  const tags = await page.evaluate(() => [...document.querySelectorAll(".story-tag")].filter((t) => +t.style.opacity > 0.05).map((t) => t.textContent));
  const line = await page.evaluate(() => document.querySelector('.story-lines [data-active="true"]')?.textContent?.trim());
  await page.screenshot({ path: `${out}/p${p}.jpg`, quality: 80 });
  console.log(p, JSON.stringify({ line, tags }));
}
console.log("errors", errors);
await browser.close();
