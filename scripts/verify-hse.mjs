// Health and safety check (About us steps 8-20): captures the page with each step centred (1440, 768, 390), past the last
// step, and the reduced-motion layout; reports the scene state, overflow and console errors.
// node scripts/verify-solutions.mjs [base]   (PW_CHANNEL=chrome uses the installed Chrome)
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:4321";
const out = "artifacts/verification/hse";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const [w, h] of [[1440, 900], [768, 1024], [390, 844]]) {
  for (const reduced of [false, true]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, reducedMotion: reduced ? "reduce" : "no-preference", isMobile: w < 768, hasTouch: w < 768 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errors.push(m.text()));
    await page.goto(`${base}/about/`, { waitUntil: "load" });
    if (reduced) {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/${w}-reduced.jpg`, quality: 80, fullPage: true });
      const r = await page.evaluate(() => ({ enhanced: document.querySelector("[data-solutions]").dataset.enhanced ?? "no", canvas: !!document.querySelector(".sol-stage canvas"), overflow: document.documentElement.scrollWidth > innerWidth }));
      console.log(w, "reduced", JSON.stringify(r), errors.slice(0, 3));
    } else {
      await page.waitForFunction(() => document.querySelector(".sol-stage")?.classList.contains("is-in"), null, { timeout: 30000 }).catch(() => errors.push("scene not live after 30 s"));
      // The Shaders backlight loads after the first scroll (WebGPU, high/medium tiers only).
      await page.evaluate(() => { scrollTo(0, 2); scrollTo(0, 0); });
      const light = await page.waitForFunction(() => document.querySelector(".sol-light")?.classList.contains("is-in"), null, { timeout: 25000 }).then(() => "live", () => "absent");
      for (const k of [7, 8, 9, 10, 12, 13, 15, 18, 20, "end"]) {
        await page.evaluate((k) => {
          const steps = [...document.querySelectorAll("[data-step]")];
          if (k === "end") return scrollTo(0, document.body.scrollHeight);
          const i = Math.floor(k), f = k - i, c = (s) => { const r = s.getBoundingClientRect(); return r.top + scrollY + r.height / 2; };
          const y = steps[i + 1] ? c(steps[i]) + f * (c(steps[i + 1]) - c(steps[i])) : c(steps[i]);
          scrollTo(0, y - innerHeight / 2);
        }, k);
        await page.waitForTimeout(1600);
        await page.screenshot({ path: `${out}/${w}-p${k}.jpg`, quality: 80 });
      }
      const r = await page.evaluate((light) => ({ light, tier: document.documentElement.dataset.tier, enhanced: document.querySelector("[data-solutions]").dataset.enhanced, overflow: document.documentElement.scrollWidth > innerWidth, opacityAtEnd: document.querySelector(".sol-stage").style.opacity }), light);
      console.log(w, JSON.stringify(r), errors.slice(0, 3));
    }
    await page.close();
  }
}
await browser.close();
