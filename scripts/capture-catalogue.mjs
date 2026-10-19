// Renders the real catalogue models to transparent stills for fallbacks:
// public/catalogue/<id>.webp (range) and house.webp (build story). ring.webp is kept from the earlier Meet ring.
// Usage: npm run dev, then node scripts/capture-catalogue.mjs [ffmpeg.exe]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ffmpeg = process.argv[2] ?? require("@ffmpeg-installer/ffmpeg").path;
const base = process.env.PREVIEW_URL ?? "http://127.0.0.1:4321";
const ids = ["hollow-9inch", "hollow-6inch", "stone-dust-9inch", "stone-dust-6inch", "lebanese-9inch", "lebanese-6inch", "interlock-block", "ishape-paver", "zigzag-paver", "hexagon-paver", "bowtie-paver", "rectangular-paver", "cross-paver", "square-paver"];
const css = `html,body{background:transparent!important}.studio-stage{background:none!important}.studio-stage::after,.stage-tools,.stage-hint,.stage-fallback,.ring-fallback,.ring-frame::before,.story-overlay,.story-stage::before,.site-header{display:none!important}`;
mkdirSync("public/catalogue", { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await page.addInitScript(() => document.documentElement.setAttribute("data-capture", ""));
const save = async (el, name) => {
  const png = `public/catalogue/${name}.png`;
  await el.screenshot({ path: png, omitBackground: true });
  execFileSync(ffmpeg, ["-v", "error", "-y", "-i", png, "-vf", "scale=iw/1.5:-1", "-c:v", "libwebp", "-quality", "86", "-pix_fmt", "yuva420p", `public/catalogue/${name}.webp`]);
  rmSync(png);
  console.log(name);
};
// ONLY=scenes re-captures just the house still.
// IDS=a,b re-captures just those products.
for (const id of process.env.ONLY === "scenes" ? [] : process.env.IDS ? process.env.IDS.split(",") : ids) {
  for (let attempt = 1; ; attempt++) { // one retry: a cold dev server can be slow to compile
    try {
      await page.goto(`${base}/products/${id}/`, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: css });
      await page.evaluate(() => { const el = document.querySelector(".studio"); scrollTo({ top: scrollY + el.getBoundingClientRect().top - 90, behavior: "instant" }); });
      await page.waitForSelector('[data-range-canvas][data-state="ready"]', { timeout: 60000 });
      break;
    } catch (error) { if (attempt >= 2) throw error; }
  }
  await page.waitForTimeout(2400);
  await save(await page.$(".studio-stage"), id);
}
await page.goto(base + "/", { waitUntil: "networkidle" });
await page.addStyleTag({ content: css });
// Build story (3D mode only): the finished house, its reduced-motion/no-JS still.
if (await page.$("[data-story-canvas]")) {
  await page.evaluate(() => { const el = document.querySelector(".story-track"); const r = el.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + (r.height - innerHeight) * 0.995, behavior: "instant" }); });
  await page.waitForSelector('[data-story-canvas][data-state="ready"]', { timeout: 60000 });
  await page.waitForTimeout(6000);
  await save(await page.$(".story-stage"), "house");
}
await browser.close();
