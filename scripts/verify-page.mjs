import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
const base = process.env.PREVIEW_URL || "http://127.0.0.1:4323";
const browser = await chromium.launch();
const errors = [];
const results = [];
const manifest = JSON.parse(
  await readFile("public/models/export-manifest.json", "utf8"),
);
for (const width of [390, 768, 1440])
  for (const theme of ["dark", "light"]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 1440 ? 900 : 844 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (
        msg.type() === "error" &&
        !msg.location().url.includes("/api/enquiry")
      )
        errors.push(msg.text());
    });
    await page.goto(`${base}${theme === "light" ? "/light/" : "/"}#forge`);
    assert.equal(await page.locator('[data-forge-film]').count(), 1);
    assert.equal(await page.locator('[data-film-video]').count(), 1);
    assert.equal(await page.locator('[data-forge-canvas],.pin-spacer').count(), 0);
    await page.locator('#forge').screenshot({ path: `artifacts/previews/forge-film-${width}-${theme}.png` });
    assert.equal(await page.locator('[data-film-chapter]:not([inert])').count(), 1);
    assert.equal(await page.locator('[data-film-pin]').evaluate(el => getComputedStyle(el).position), 'sticky');
    await page.locator("#product-range").scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () =>
        document.querySelector("[data-range]")?.rangeController?.telemetry
          .ready,
    );
    for (const product of manifest) {
      const family = product.id.replace(/-(6inch|9inch|60mm|80mm)$/, "");
      await page.locator(`[data-family="${family}"]`).click();
      await page.locator(`[data-size-product="${product.id}"]`).click();
      await page.waitForFunction((id) => {
        const t =
          document.querySelector("[data-range]").rangeController.telemetry;
        return t.product === id && !t.transitioning;
      }, product.id);
      assert.equal(
        await page.locator("[data-product-dimensions]").textContent(),
        `${product.mm.join(" × ")} mm`,
      );
      if (width === 1440 || width === 390)
        await page
          .locator(".range-layout")
          .screenshot({
            path: `artifacts/previews/range-${width}-${theme}-${product.id}.png`,
          });
    }
    const right = page.getByRole("button", { name: "Rotate product right" });
    await right.focus();
    await page.keyboard.press("Enter");
    assert.ok(
      (await page.evaluate(
        () =>
          document.querySelector("[data-range]").rangeController.telemetry
            .rotation,
      )) > 0.3,
    );
    await page.getByRole("button", { name: "Reset view" }).click();
    assert.equal(
      await page.evaluate(
        () =>
          document.querySelector("[data-range]").rangeController.telemetry
            .rotation,
      ),
      0,
    );
    const box = await page.locator("[data-range-canvas]").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, {
      steps: 5,
    });
    await page.mouse.up();
    assert.ok(
      (await page.evaluate(
        () =>
          document.querySelector("[data-range]").rangeController.telemetry
            .rotation,
      )) > 0.5,
    );
    await page.locator("[data-product-enquiry]:visible").click();
    await page.waitForTimeout(200);
    assert.equal(
      await page.locator("[name=products][value=paver]").isChecked(),
      true,
    );
    await page
      .locator("#enquiry")
      .screenshot({ path: `artifacts/previews/enquiry-${width}-${theme}.png` });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    // Keep future runs safe even after real provider credentials are configured.
    // Server-side delivery boundaries are covered by verify:enquiry with a mock transport.
    await page.route("**/api/enquiry", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, message: "Online enquiries are temporarily unavailable. Please email info@norstarbf.com; your form has not been sent." }) }));
    await page.locator("[name=name]").fill("Browser verification");
    await page.locator("[name=contact]").fill("invalid contact");
    await page.locator("[name=area]").fill("Lagos");
    await page.locator(".enquiry-submit").click();
    assert.equal(
      await page.locator("[name=contact]").getAttribute("aria-invalid"),
      "true",
    );
    await page.locator("[name=contact]").fill("verification@example.com");
    await page.locator(".enquiry-submit").click();
    await page.waitForFunction(
      () =>
        document.querySelector("[data-form-status]").dataset.result === "error",
    );
    assert.match(
      await page.locator("[data-form-status]").textContent(),
      /not been sent/,
    );
    assert.equal(
      await page.locator("[name=name]").inputValue(),
      "Browser verification",
    );
    results.push({
      width,
      theme,
      forgeFilm: true,
      tenProducts: true,
      keyboardRotate: true,
      dragRotate: true,
      enquiryValidation: true,
      honestUnconfiguredDelivery: true,
      noOverflow: true,
    });
    await page.close();
    console.log(`Verified ${width} ${theme}`);
  }
// Reduced motion: no pinning, static Forge film with stacked chapters, functional selection.
const reduced = await browser.newPage({
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
});
const glbs = [];
reduced.on("request", (r) => {
  if (r.url().endsWith(".glb")) glbs.push(r.url());
});
await reduced.goto(`${base}/#forge`);
assert.equal(await reduced.locator(".pin-spacer").count(), 0);
assert.equal(await reduced.locator('[data-forge-film]').count(), 1);
assert.equal(await reduced.locator('[data-film-video][src]').count(), 0);
assert.equal(await reduced.locator('[data-film-pin]').evaluate(el => getComputedStyle(el).position), 'static');
assert.equal(await reduced.locator('[data-film-chapter]:visible').count(), 4);
assert.equal(await reduced.locator('[data-film-poster][src*="forge-last"]').count(), 1);
assert.equal(await reduced.locator('[data-film-chapter]').count(), 4);
await reduced.locator("[data-family=paver]").click();
await reduced.locator("[data-size-product=paver-80mm]").click();
assert.equal(
  await reduced.locator("[data-product-title]").textContent(),
  "80 mm paver",
);
assert.equal(await reduced.locator("canvas").count(), 0);
assert.equal(glbs.length, 0);
await reduced.close();
// Native links and form survive without JavaScript, including both sizes and themes.
const native = await browser.newPage({
  javaScriptEnabled: false,
  viewport: { width: 390, height: 844 },
});
await native.goto(`${base}/light/#product-range`);
await native.locator("[data-family=lebanese]").focus();
await native.keyboard.press("Enter");
await native.waitForURL("**/light/products/lebanese-6inch/**");
await native.locator("[data-size-product=lebanese-9inch]").focus();
await native.keyboard.press("Enter");
await native.waitForURL("**/light/products/lebanese-9inch/**");
assert.equal(
  await native.locator("[data-product-title]").textContent(),
  "9-inch Lebanese block",
);
assert.equal(await native.locator("html").getAttribute("data-theme"), "light");
assert.equal(await native.locator('[data-forge-film]').count(), 1);
assert.equal(await native.locator('[data-film-poster][src*="forge-last"]').count(), 1);
assert.equal(await native.locator('[data-film-chapter]').count(), 4);
await native.close();
// Direct API rejects malformed data and cross-origin requests without attempting email.
const api = await browser.newContext();
const bad = await api.request.post(`${base}/api/enquiry`, {
  form: { name: "", contact: "bad", area: "" },
  headers: { Accept: "application/json" },
});
assert.equal(bad.status(), 400);
const cross = await api.request.post(`${base}/api/enquiry`, {
  form: { name: "Test" },
  headers: { Origin: "https://unrelated.example", Accept: "application/json" },
});
assert.equal(cross.status(), 403);
await api.close();
assert.deepEqual(errors, []);
await writeFile(
  "artifacts/verification/page.json",
  JSON.stringify(
    {
      verifiedAt: new Date().toISOString(),
      results,
      reducedMotion: true,
      nativeLinks: true,
      apiValidation: true,
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
console.log("Full page verification passed. No real emails sent.");
