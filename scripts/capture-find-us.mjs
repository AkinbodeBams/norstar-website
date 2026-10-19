// Captures the "Find us" map (overview and zoomed on the pin) for the FigCraft design file.
// Dev server must be running (npm run dev). Output: artifacts/figcraft/find-us/*.png
// Run: node scripts/capture-find-us.mjs [base-url]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:4321/";
const out = new URL("../artifacts/figcraft/find-us/", import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const [name, width, height, scale] of [["desktop", 1440, 900, 1], ["mobile", 390, 844, 2]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.goto(base, { waitUntil: "load" });
  await page.addStyleTag({ content: ".site-header { display: none !important; }" });
  const toSection = () => page.evaluate(() => { const s = document.getElementById("find-us"); window.scrollTo(0, s.getBoundingClientRect().top + scrollY); });
  await toSection();
  await page.waitForSelector('[data-map-canvas][data-state="ready"]', { timeout: 60000 });
  await toSection();
  await page.waitForTimeout(4500); // fly-in
  // Viewport shots clipped to the stage (element shots left the lower stage unpainted).
  const h = await page.evaluate(() => Math.round(document.querySelector(".findus-stage").getBoundingClientRect().height));
  const shot = (file) => page.screenshot({ path: new URL(file, out).pathname.slice(1), clip: { x: 0, y: 0, width, height: Math.min(h, height) } });
  await shot(`${name}-overview.png`);
  await page.click("[data-map-pin]");
  await page.waitForTimeout(7000); // fly to the pin and card fade-in (frames run slow while capturing)
  await shot(`${name}-pin.png`);
  await page.close();
}
await browser.close();
console.log("Saved to", decodeURIComponent(out.pathname.slice(1)));
