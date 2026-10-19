import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, writeFile, readFile } from "node:fs/promises";
const base = process.env.PREVIEW_URL || "http://127.0.0.1:4321";
const out = "artifacts/verification";
await mkdir(out, { recursive: true });
await mkdir("artifacts/previews", { recursive: true });
const browser = await chromium.launch({ headless: true });
const results = [];
const errors = [];
const manifest = JSON.parse(
  await readFile("public/models/export-manifest.json", "utf8"),
);
const ready = (page) =>
  page.waitForFunction(
    () =>
      document.querySelector("[data-product-ring]")?.dataset.state === "ready",
    null,
    { timeout: 90000 },
  );
const telemetry = (page) =>
  page.evaluate(
    () =>
      document.querySelector("[data-product-ring]").sceneController.telemetry,
  );
const gotoMeet = async (page) => {
  await page.locator("#meet-blockforge").scrollIntoViewIfNeeded();
  await ready(page);
};
for (const width of [390, 768, 1440])
  for (const theme of ["dark", "light"]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 1440 ? 900 : 844 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}${theme === "light" ? "/light/" : "/"}`);
    await gotoMeet(page);
    await page.evaluate(() =>
      document
        .querySelector("[data-product-ring]")
        .sceneController.setRunning(false),
    );
    const info = await telemetry(page);
    assert.equal(info.products.length, 10);
    for (const model of info.products) {
      const source = manifest.find((p) => p.id === model.id);
      [source.mm[0], source.mm[2], source.mm[1]].forEach((mm, i) =>
        assert.ok(Math.abs(model.dimensions[i] * 1000 - mm) < 0.01),
      );
      assert.ok(model.colorMap && model.normalMap);
      assert.equal(model.meshCount, 1);
    }
    const layout = await page.evaluate(() => {
      const section = document
        .querySelector("#meet-blockforge")
        .getBoundingClientRect();
      const copy = document.querySelector(".meet-copy").getBoundingClientRect();
      const ring = document
        .querySelector(".ring-frame")
        .getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        section: section.toJSON(),
        copy: copy.toJSON(),
        ring: ring.toJSON(),
        theme: document.documentElement.dataset.theme,
        decorative: document.querySelector(".ring-frame").hasAttribute("inert"),
        bounds: document
          .querySelector("[data-product-ring]")
          .sceneController.inspectBounds(),
      };
    });
    assert.equal(layout.theme, theme);
    assert.equal(layout.overflow, false);
    assert.ok(layout.decorative);
    if (width < 1001) assert.ok(layout.ring.top >= layout.copy.bottom + 39);
    else assert.ok(layout.ring.left > layout.copy.right);
    assert.ok(
      layout.bounds.every(
        (b) => b.left > -1 && b.right < 1 && b.bottom > -1 && b.top < 1,
      ),
    );
    await page
      .locator("#meet-blockforge")
      .screenshot({ path: `artifacts/previews/meet-${width}-${theme}.png` });
    results.push({ width, theme, products: info.products, layout });
    await page.close();
  }
// Observe one complete revolution, sampling projected bounds throughout it.
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(base);
await gotoMeet(page);
// Sample rotation and the monotonic browser clock together, avoiding IPC and
// host wall-clock adjustments during software-rendered browser verification.
const timedTelemetry = () => page.evaluate(() => new Promise(resolve => {
  requestAnimationFrame(sampledAt => resolve({
    ...document.querySelector('[data-product-ring]').sceneController.telemetry,
    sampledAt,
  }));
}));
const start = await timedTelemetry();
for (let i = 0; i < 10; i++) {
  await page.waitForTimeout(2100);
  const bounds = await page.evaluate(() =>
    document
      .querySelector("[data-product-ring]")
      .sceneController.inspectBounds(),
  );
  assert.ok(
    bounds.every(
      (b) => b.left > -1 && b.right < 1 && b.bottom > -1 && b.top < 1,
    ),
  );
}
const end = await timedTelemetry();
const elapsed = (end.sampledAt - start.sampledAt) / 1000;
const measuredPeriod =
  (elapsed * 2 * Math.PI) / (end.rotation - start.rotation);
assert.ok(Math.abs(measuredPeriod - 20) < 1, `period ${measuredPeriod}`);
assert.deepEqual(end.camera, start.camera);
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
await page.waitForTimeout(500);
const offscreen = await telemetry(page);
await page.waitForTimeout(600);
assert.equal((await telemetry(page)).rotation, offscreen.rotation);
assert.equal(offscreen.running, false);
await gotoMeet(page);
// Exercise the document visibility event through a controlled hidden-state override.
await page.evaluate(() => {
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
});
await page.waitForTimeout(200);
const hidden = await telemetry(page);
await page.waitForTimeout(500);
assert.equal((await telemetry(page)).rotation, hidden.rotation);
assert.equal(hidden.running, false);
await page.evaluate(() => {
  delete document.hidden;
  document.dispatchEvent(new Event("visibilitychange"));
});
await page.waitForTimeout(100);
assert.equal((await telemetry(page)).running, true);
await page.emulateMedia({ reducedMotion: "reduce" });
await page.waitForTimeout(100);
assert.equal((await telemetry(page)).running, false);
assert.equal(
  await page.locator("[data-product-ring]").getAttribute("data-state"),
  "static",
);
await page.close();
const fallbacks = [];
for (const mode of [
  "reduced-motion",
  "no-webgl",
  "model-failure",
  "no-javascript",
]) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    javaScriptEnabled: mode !== "no-javascript",
    reducedMotion: mode === "reduced-motion" ? "reduce" : "no-preference",
  });
  const tab = await context.newPage();
  const modelRequests = [];
  tab.on("request", (request) => {
    if (request.url().endsWith(".glb")) modelRequests.push(request.url());
  });
  if (mode === "no-webgl")
    await tab.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return /webgl/.test(type) ? null : get.call(this, type, ...args);
      };
    });
  if (mode === "model-failure")
    await tab.route("**/models/*.glb", (route) =>
      route.fulfill({ status: 503, body: "Test unavailable model" }),
    );
  await tab.goto(base);
  await tab.locator("#meet-blockforge").scrollIntoViewIfNeeded();
  if (mode === "no-webgl" || mode === "model-failure")
    await tab.waitForFunction(
      () =>
        document.querySelector("[data-product-ring]").dataset.state ===
        "failed",
    );
  await tab.waitForFunction(() => {
    const image = document.querySelector(".ring-fallback");
    return image.complete && image.naturalWidth > 0;
  });
  const opacity = await tab
    .locator(".ring-fallback")
    .evaluate((el) => getComputedStyle(el).opacity);
  assert.equal(opacity, "1");
  assert.equal(
    await tab.locator(".meet-copy a").getAttribute("href"),
    "#product-range",
  );
  if (
    mode === "reduced-motion" ||
    mode === "no-javascript" ||
    mode === "no-webgl"
  )
    assert.equal(modelRequests.length, 0);
  await tab
    .locator("#meet-blockforge")
    .screenshot({ path: `artifacts/previews/meet-fallback-${mode}.png` });
  fallbacks.push({
    mode,
    modelRequests: modelRequests.length,
    fallbackVisible: true,
  });
  await context.close();
}
const lazy = await browser.newPage({ viewport: { width: 1440, height: 600 } });
const requested = [];
lazy.on("request", (req) => requested.push(req.url()));
await lazy.goto(base);
await lazy.waitForTimeout(500);
assert.equal(requested.filter((url) => url.endsWith(".glb")).length, 0);
assert.equal(requested.filter((url) => /ring-scene/.test(url)).length, 0);
assert.deepEqual(errors, []);
await writeFile(
  `${out}/meet.json`,
  JSON.stringify(
    {
      verifiedAt: new Date().toISOString(),
      results,
      measuredPeriod,
      offscreenPause: true,
      hiddenPause: "controlled visibility-state event",
      reducedMotion: true,
      lazyRendererAndAssets: true,
      fallbacks,
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
console.log(
  `Meet verified at all six viewport/theme combinations. Revolution: ${measuredPeriod.toFixed(2)} s. Offscreen/hidden pause, lazy loading, four fallback cases passed.`,
);
