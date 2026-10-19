import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const base = process.env.PREVIEW_URL || "http://localhost:4321";
const output = fileURLToPath(new URL("../artifacts/forge-film/browser/", import.meta.url));
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const results = [];
try {
  for (const width of [320, 390, 768, 1440]) {
    for (const theme of ["dark", "light"]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      const films = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("request", request => { if (request.url().includes("/video/")) films.push(request.url()); });
      await page.goto(`${base}${theme === "light" ? "/light/" : "/"}`);
      await page.waitForTimeout(200);
      const near = await page.locator("[data-film-scroll]").evaluate(el => el.getBoundingClientRect().top <= innerHeight * 2);
      if (!near) assert.equal(films.length, 0, "Video must not load before approaching Forge");
      else assert(films.length <= 1);
      for (const [progress, chapter] of [[0.05, 0], [0.35, 1], [0.59, 2], [0.9, 3], [0.35, 1]]) {
        await page.evaluate(p => {
          const wrapper = document.querySelector("[data-film-scroll]");
          const stage = document.querySelector("[data-film-pin]");
          scrollTo({ top: scrollY + wrapper.getBoundingClientRect().top + (wrapper.offsetHeight - stage.offsetHeight) * p, behavior: "instant" });
        }, progress);
        await page.waitForFunction(index => document.querySelector("[data-forge-film]").dataset.chapter === String(index), chapter);
        await page.waitForTimeout(700);
        await page.waitForFunction(() => {
          const video = document.querySelector("[data-film-video]");
          return video.readyState >= 2 && !video.seeking;
        });
        const state = await page.evaluate(() => {
          const video = document.querySelector("video");
          return { time: video.currentTime, duration: video.duration, overflow: document.documentElement.scrollWidth > innerWidth,
            visible: [...document.querySelectorAll("[data-film-chapter]")].filter(item => !item.inert).length };
        });
        assert.equal(state.duration, 10.875);
        assert.equal(state.overflow, false);
        assert.equal(state.visible, 1);
        const ranges = [[0, 1], [1, 3], [3, 4.5], [4.5, 10.875]];
        assert(state.time >= ranges[chapter][0] && state.time <= ranges[chapter][1], JSON.stringify(state));
        if (width === 390 || width === 1440) await page.screenshot({ path: `${output}/${width}-${theme}-${chapter}.png` });
      }
      await page.locator(".film-skip").click();
      await page.waitForFunction(() => Math.abs(document.querySelector("#product-range").getBoundingClientRect().top) < 100);
      assert.deepEqual(errors, []);
      results.push({ width, theme, scrubForwardBackward: true, lazy: true, overflow: false });
      await page.close();
    }
  }
  for (const mode of ["reduced", "no-js", "blocked", "slow", "landscape"]) {
    const page = await browser.newPage({ viewport: { width: mode === "landscape" ? 844 : 390, height: mode === "landscape" ? 390 : 844 }, reducedMotion: mode === "reduced" ? "reduce" : "no-preference", javaScriptEnabled: mode !== "no-js" });
    if (mode === "slow") await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { effectiveType: "2g" }, configurable: true }));
    const films = [];
    page.on("request", request => { if (request.url().includes("/video/")) films.push(request.url()); });
    if (mode === "blocked") await page.route("**/video/**", route => route.abort());
    await page.goto(`${base}/#forge`);
    await page.waitForTimeout(800);
    if (["reduced", "no-js", "landscape"].includes(mode)) {
      assert.equal(films.length, 0);
      assert.equal(await page.locator("[data-film-chapter]:visible").count(), 4);
      assert.equal(await page.locator("[data-film-pin]").evaluate(el => getComputedStyle(el).position), "static");
      assert.equal(await page.locator("[data-film-poster]").getAttribute("src"), "/images/forge-last.webp");
    } else if (mode === "slow") {
      assert.equal(films.length, 0);
      assert.equal(await page.locator("[data-forge-film]").getAttribute("data-video-ready"), "false");
      assert.equal(await page.locator("[data-film-poster]").getAttribute("src"), "/images/forge-first.webp");
    } else {
      assert.equal(await page.locator("[data-forge-film]").getAttribute("data-video-ready"), "false");
      assert.equal(await page.locator("[data-film-poster]").getAttribute("src"), "/images/forge-first.webp");
      await page.evaluate(() => {
        const wrapper = document.querySelector("[data-film-scroll]");
        const stage = document.querySelector("[data-film-pin]");
        scrollTo({ top: scrollY + wrapper.getBoundingClientRect().top + wrapper.offsetHeight - stage.offsetHeight, behavior: "instant" });
      });
      await page.waitForFunction(() => document.querySelector("[data-forge-film]").dataset.chapter === "3");
      assert.equal(await page.locator("[data-film-poster]").getAttribute("src"), "/images/forge-last.webp");
    }
    results.push({ mode, passed: true });
    await page.close();
  }
  const lifecycle = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await lifecycle.goto(`${base}/#forge`);
  await lifecycle.waitForFunction(() => document.querySelector('[data-film-video]').readyState >= 2);
  await lifecycle.waitForTimeout(800);
  await lifecycle.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hiddenTime = await lifecycle.locator('[data-film-video]').evaluate(el => el.currentTime);
  await lifecycle.evaluate(() => {
    const wrapper = document.querySelector('[data-film-scroll]');
    const stage = document.querySelector('[data-film-pin]');
    scrollTo({ top: scrollY + wrapper.getBoundingClientRect().top + (wrapper.offsetHeight - stage.offsetHeight) * 0.9, behavior: 'instant' });
  });
  await lifecycle.waitForTimeout(600);
  assert.equal(await lifecycle.locator('[data-film-video]').evaluate(el => el.currentTime), hiddenTime);
  await lifecycle.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await lifecycle.waitForFunction(() => document.querySelector('[data-forge-film]').dataset.chapter === '3');
  await lifecycle.emulateMedia({ reducedMotion: 'reduce' });
  await lifecycle.waitForFunction(() => document.querySelector('[data-forge-film]').dataset.filmEnhanced === 'false');
  assert.equal(await lifecycle.locator('[data-film-chapter]:not([inert])').count(), 4);
  await lifecycle.emulateMedia({ reducedMotion: 'no-preference' });
  await lifecycle.waitForFunction(() => document.querySelector('[data-forge-film]').dataset.filmEnhanced === 'true');
  assert.equal(await lifecycle.locator('[data-film-chapter]:not([inert])').count(), 1);
  await lifecycle.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await lifecycle.waitForTimeout(800);
  const offscreenTime = await lifecycle.locator('[data-film-video]').evaluate(el => el.currentTime);
  await lifecycle.waitForTimeout(600);
  assert.equal(await lifecycle.locator('[data-film-video]').evaluate(el => el.currentTime), offscreenTime);
  results.push({ controlledHiddenPause: true, offscreenPause: true, motionPreferenceToggle: true });
  await lifecycle.close();
  await writeFile(`${output}/results.json`, JSON.stringify({ results, checkedAt: new Date().toISOString() }, null, 2));
  console.log("Forge checks passed: responsive themes, lazy video, forward/back seeking, anchors, reduced motion, no-JS, blocked/2g/landscape fallback, lifecycle.");
} finally {
  await browser.close();
}
