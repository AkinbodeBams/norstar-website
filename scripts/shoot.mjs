// Dev capture helper: node scripts/shoot.mjs <out-dir> <width> <height> <path> <scrollTargets...>
// scroll targets: a CSS selector (scrolls it to top), a number (px), or "f:<0-1>" for Forge progress.
import { chromium } from "playwright";
const [out, w, h, path = "/", ...targets] = process.argv.slice(2);
const base = process.env.PREVIEW_URL ?? "http://127.0.0.1:4321";
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }); // real GPU
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("console:", m.text()); });
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto(base + path, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
let i = 0;
for (const t of targets.length ? targets : ["0"]) {
  await page.evaluate(async (t) => {
    let y = 0;
    if (t.startsWith("s:")) { const el = document.querySelector(".story-track"); const r = el.getBoundingClientRect(); y = scrollY + r.top + (r.height - innerHeight) * Number(t.slice(2)); }
    else if (t.startsWith("d:")) { const el = document.querySelector(".drop-track"); const r = el.getBoundingClientRect(); y = scrollY + r.top + (r.height - innerHeight) * Number(t.slice(2)); }
    else if (t.startsWith("f:")) { const el = document.querySelector(".forge-track"); const r = el.getBoundingClientRect(); y = scrollY + r.top + (r.height - innerHeight) * Number(t.slice(2)); }
    else if (/^\d+$/.test(t)) y = Number(t);
    else { const el = document.querySelector(t); y = scrollY + el.getBoundingClientRect().top; }
    window.scrollTo({ top: y, behavior: "instant" });
  }, t);
  await page.waitForTimeout(/^[fds]:/.test(t) ? 5000 : 2200);
  const file = `${out}/${w}-${path.replace(/\W+/g, "_")}-${String(i++).padStart(2, "0")}.png`;
  await page.screenshot({ path: file });
  console.log(file);
}
await browser.close();
