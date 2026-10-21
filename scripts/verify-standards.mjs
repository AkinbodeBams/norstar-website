// Strength and standards check: captures the pinned floating-picture section at points along its
// track (1440, 768, 390) and the reduced-motion list, and reports what each capture shows
// (active copy, visible pictures, overflow, console errors).
// node scripts/verify-standards.mjs [base]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:4326";
const out = "artifacts/verification/standards";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const [w, h] of [[1440, 900], [768, 1024], [390, 844]]) {
  for (const reduced of [false, true]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, reducedMotion: reduced ? "reduce" : "no-preference", isMobile: w < 768, hasTouch: w < 768 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(`${base}/?tier=static#standards`, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    if (reduced) {
      await page.evaluate(() => document.querySelector(".quality-list").scrollIntoView());
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${out}/${w}-reduced.jpg`, quality: 80 });
      const r = await page.evaluate(() => ({ enhanced: document.querySelector("[data-standards]").dataset.enhanced ?? "no", items: document.querySelectorAll(".quality-item").length, overflow: document.documentElement.scrollWidth > innerWidth }));
      console.log(w, "reduced", JSON.stringify(r), errors.slice(0, 3));
    } else {
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        await page.evaluate((f) => { const t = document.querySelector(".quality-track"); scrollTo(0, scrollY + t.getBoundingClientRect().top + f * (t.offsetHeight - innerHeight)); }, f);
        await page.waitForTimeout(1400);
        await page.screenshot({ path: `${out}/${w}-p${f}.jpg`, quality: 80 });
        const r = await page.evaluate(() => ({
          active: document.querySelector('.quality-item[data-active="true"] h3')?.textContent,
          figs: [...document.querySelectorAll(".quality-figure")].filter((f) => getComputedStyle(f).visibility === "visible" && +getComputedStyle(f).opacity > 0.05).length,
          overflow: document.documentElement.scrollWidth > innerWidth,
        }));
        console.log(w, f, JSON.stringify(r));
      }
      if (errors.length) console.log(w, "errors", errors.slice(0, 3));
    }
    await page.close();
  }
}
await browser.close();
