import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
page.on("console", (msg) => {
  if (msg.type() === "error") console.log("CONSOLE", msg.text());
});
await page.goto("http://127.0.0.1:4321/#forge");
await page.locator('#forge').screenshot({ path: 'artifacts/previews/forge-placeholder.png' });
await page.locator("#product-range").scrollIntoViewIfNeeded();
await page.waitForFunction(
  () =>
    document.querySelector("[data-range]")?.rangeController?.telemetry.ready,
);
await page
  .locator("#product-range")
  .screenshot({ path: "artifacts/previews/range-desktop-dark.png" });
console.log(
  await page.evaluate(() => ({
    forge: 'Static placeholder; scroll video pending',
    range: document.querySelector("[data-range]").rangeController.telemetry,
  })),
);
await browser.close();
