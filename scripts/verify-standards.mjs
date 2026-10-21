// Strength and standards check: captures the pinned floating-picture section at points along its
// track (1440, 768, 390) and the reduced-motion list, and reports what each capture shows
// (active copy, visible pictures, overflow, console errors).
// node scripts/verify-standards.mjs [base]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:4326";
const out = "artifacts/verification/standards";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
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
      // Each point centred (the track spans n − 1 + 0.5 points), then the end.
      for (const k of [0, 1, 2, 3, 4, 5, 5.5]) {
        const f = +(k / 5.5).toFixed(3);
        await page.evaluate((f) => { const t = document.querySelector(".quality-track"); scrollTo(0, scrollY + t.getBoundingClientRect().top + f * (t.offsetHeight - innerHeight)); }, f);
        await page.waitForTimeout(1400);
        await page.screenshot({ path: `${out}/${w}-point${k}.jpg`, quality: 80 });
        const t0 = await page.evaluate(() => document.querySelector(".quality-figure video")?.currentTime ?? 0);
        await page.waitForTimeout(500);
        const r = await page.evaluate((t0) => {
          const v = document.querySelector(".quality-figure video");
          return {
            active: document.querySelector('.quality-item[data-active="true"] h3')?.textContent,
            figs: [...document.querySelectorAll(".quality-figure")].filter((f) => getComputedStyle(f).visibility === "visible" && +getComputedStyle(f).opacity > 0.05).length,
            overflow: document.documentElement.scrollWidth > innerWidth,
            clip: v ? { loaded: !!v.currentSrc, playing: !v.paused && v.currentTime !== t0 } : null,
          };
        }, t0);
        console.log(w, f, JSON.stringify(r));
      }
      if (errors.length) console.log(w, "errors", errors.slice(0, 3));
    }
    await page.close();
  }
}
await browser.close();
