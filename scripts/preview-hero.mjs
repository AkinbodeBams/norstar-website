import { chromium } from "playwright";
const browser = await chromium.launch();
for (const width of [390, 1440])
  for (const theme of ["dark", "light"]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    await page.goto(
      `http://127.0.0.1:4323/${theme === "light" ? "light/" : ""}`,
    );
    await page.evaluate(() => document.fonts.ready);
    await page
      .locator(".hero")
      .screenshot({ path: `artifacts/previews/hero-${width}-${theme}.png` });
    await page.close();
  }
await browser.close();
