import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:4330";
const out = "artifacts/verification/block-uses";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const report = { base, at: new Date().toISOString(), runs: [], failures: [] };
const check = (condition, message) => { if (!condition) report.failures.push(message); };
try {
  for (const [width, height] of [[1440, 900], [768, 1024], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 900 });
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto(`${base}/?debug#block-uses`, { waitUntil: "load" });
    await page.mouse.wheel(0, 1);
    await page.waitForFunction(() => document.querySelector("[data-proof]")?.dataset.live === "true", null, { timeout: 120000 });
    await page.waitForFunction(() => window.__stage?.views.some(v => v.name === "story"), null, { timeout: 120000 });
    const beats = [];
    for (let i = 0; i < 5; i++) {
      await page.evaluate(index => {
        const t = document.querySelector(".proof-track");
        scrollTo(0, t.getBoundingClientRect().top + scrollY + ((index + 0.08) / 4.4) * (t.offsetHeight - innerHeight));
      }, i);
      await page.waitForFunction(index => document.querySelector(`[data-proof] [data-line="${index}"]`)?.dataset.active === "true", i);
      await page.waitForFunction(() => window.__stage?.last?.name === "standards");
      await page.waitForTimeout(1000);
      const beat = await page.locator(`[data-proof] [data-line="${i}"]`).evaluate(el => {
        const r = el.querySelector(".proof-copy").getBoundingClientRect();
        return { title: el.querySelector("h3").textContent, product: el.querySelector("img").alt, fits: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 };
      });
      check(beat.fits, `${width}: caption ${i} outside viewport`);
      beats.push(beat);
      if (i === 0 || i === 2 || i === 4) await page.screenshot({ path: `${out}/uses-${width}-${i}.png` });
    }
    for (const item of await page.locator(".quality-heading > *, .quality-item, .quality-contact").all()) {
      await item.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1000);
    }
    const layout = await page.evaluate(() => {
      const standards = document.querySelector("#standards"), range = document.querySelector("#product-range");
      const sections = [...range.parentElement.children].filter(el => el.tagName === "SECTION");
      const css = getComputedStyle(standards);
      return {
        afterRange: sections[sections.indexOf(range) + 1] === standards,
        uses: document.querySelectorAll("[data-proof] [data-line]").length,
        standards: standards.querySelectorAll("article").length,
        noCanvas: !standards.querySelector("canvas,[data-proof]"),
        background: css.backgroundColor,
        overflow: document.documentElement.scrollWidth > innerWidth,
        columns: getComputedStyle(document.querySelector(".quality-grid")).gridTemplateColumns,
      };
    });
    check(layout.afterRange && layout.uses === 5 && layout.standards === 6 && layout.noCanvas, `${width}: structure`);
    check(layout.background === "rgba(0, 0, 0, 0)" && !layout.overflow, `${width}: background/overflow`);
    await page.locator("#standards").evaluate(el => scrollTo(0, el.getBoundingClientRect().top + scrollY));
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${out}/standards-${width}.png` });
    await page.locator(".quality-contact a").click();
    await page.waitForTimeout(1200);
    const enquiryTop = await page.locator("#enquiry").evaluate(el => el.getBoundingClientRect().top);
    check(Math.abs(enquiryTop) < 200, `${width}: enquiry landing ${enquiryTop}`);
    check(errors.length === 0, `${width}: ${errors.join(", ")}`);
    report.runs.push({ width, beats, layout, enquiryTop, errors });
    console.log(`Checked ${width}px`);
    await page.close();
  }
  for (const mode of ["reduced", "no-js"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, javaScriptEnabled: mode !== "no-js", reducedMotion: mode === "reduced" ? "reduce" : "no-preference" });
    await page.goto(`${base}/#block-uses`, { waitUntil: "load" });
    await page.waitForTimeout(1200);
    const fallback = await page.evaluate(() => ({
      stills: document.querySelectorAll("[data-proof] .proof-still").length,
      standards: document.querySelectorAll("#standards article").length,
      live: document.querySelector("[data-proof]").dataset.live === "true",
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    check(fallback.stills === 5 && fallback.standards === 6 && !fallback.live && !fallback.overflow, `${mode}: fallback`);
    report.runs.push({ mode, ...fallback });
    await page.close();
  }
} finally {
  await browser.close();
  writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
}
console.log(JSON.stringify(report.failures));
if (report.failures.length) process.exitCode = 1;
