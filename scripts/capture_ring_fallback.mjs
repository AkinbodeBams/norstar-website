// Generate the required still from the real GLB ring; this is asset production, not a browser test suite.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4321/');
  await page.locator('#meet-blockforge').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('[data-product-ring]')?.dataset.state === 'ready', null, { timeout: 120000 });
  const url = await page.evaluate(() => {
    const controller = document.querySelector('[data-product-ring]').sceneController;
    controller.setRunning(false);
    return controller.capture();
  });
  await writeFile('public/images/complete-ring-gold.png', Buffer.from(url.split(',')[1], 'base64'));
  console.log('Static ring fallback generated from the actual V2 GLBs. Browser test suites were not run.');
} finally { await browser.close(); }
