import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 2,
});
page.on("pageerror", (error) => console.error("PAGE ERROR", error.message));
page.on("console", (msg) => {
  if (msg.type() === "error" || msg.type() === "warning")
    console.log(msg.type(), msg.text());
});
await page.goto(process.env.PREVIEW_URL || "http://127.0.0.1:4321/");
await page.locator("#meet-blockforge").scrollIntoViewIfNeeded();
await page.waitForFunction(
  () =>
    document.querySelector("[data-product-ring]")?.dataset.state === "ready",
  null,
  { timeout: 120000 },
);
await page.evaluate(() =>
  document
    .querySelector("[data-product-ring]")
    .sceneController.setRunning(false),
);
const info = await page.evaluate(
  () => document.querySelector("[data-product-ring]").sceneController.telemetry,
);
console.log(JSON.stringify(info));
await mkdir("artifacts/previews", { recursive: true });
await page
  .locator("#meet-blockforge")
  .screenshot({ path: "artifacts/previews/meet-desktop-dark.png" });
const url = await page.evaluate(() =>
  document.querySelector("[data-product-ring]").sceneController.capture(),
);
await writeFile(
  "public/images/complete-ring-gold.png",
  Buffer.from(url.split(",")[1], "base64"),
);
await page.setViewportSize({ width: 390, height: 844 });
await page.locator("#meet-blockforge").scrollIntoViewIfNeeded();
await page
  .locator("#meet-blockforge")
  .screenshot({ path: "artifacts/previews/meet-mobile-dark.png" });
await browser.close();
