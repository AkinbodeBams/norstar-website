// Stage B check: renders the Meet story at chosen progress values (the scene alone, read back
// from the stage canvas, composited over the page navy) and logs the render cost at each.
// node scripts/estate-frames.mjs [base] [tier] [width] [height] [p1,p2,...]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const [base = "http://127.0.0.1:4326", tier = "high", W = "1440", H = "900", list = "0.1,0.25,0.3,0.345,0.39,0.43,0.5,0.57,0.63,0.69,0.75,0.81,0.87,0.93,1"] = process.argv.slice(2);
const width = +W, height = +H, mobile = width < 768;
const out = `artifacts/verification/estate/frames-${tier}-${width}`;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
const errors = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await page.addInitScript(() => document.addEventListener("readystatechange", () => document.documentElement.setAttribute("data-capture", ""), { once: true }));
await page.goto(`${base}/?tier=${tier}&debug`, { waitUntil: "load" });
await page.evaluate(() => { const t = document.querySelector(".story-track"); window.scrollTo(0, t.getBoundingClientRect().top + scrollY + 2); });
await page.waitForFunction(() => document.querySelector("[data-story]")?.dataset.live === "true" && window.__story?.still, null, { timeout: 180000 });
const stats = [];
for (const p of list.split(",").map(Number)) {
  await page.evaluate((pp) => window.__story.still(pp), p);
  await page.waitForTimeout(250);
  const url = await page.evaluate((pp) => window.__story.still(pp), p);
  // Over the page navy, as a visitor sees it (atmosphere aside).
  const jpg = await page.evaluate(async (u) => {
    const img = new Image(); img.src = u; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const g = c.getContext("2d"); g.fillStyle = "#03173a"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    return c.toDataURL("image/jpeg", 0.86);
  }, url);
  writeFileSync(`${out}/p${String(p).padEnd(5, "0")}.jpg`, Buffer.from(jpg.split(",")[1], "base64"));
  stats.push({ p, ...(await page.evaluate((pp) => window.__story.profile?.(pp) ?? null, p)) });
}
writeFileSync(`${out}/stats.json`, JSON.stringify({ tier: await page.evaluate(() => document.documentElement.dataset.tier), stats, errors }, null, 2));
console.log(JSON.stringify(stats), errors.slice(0, 10));
await browser.close();
