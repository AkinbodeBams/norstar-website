#!/usr/bin/env node
// Opens a headed Chromium with the local dev admin header so /admin can be
// browsed interactively (browsers cannot set custom headers themselves).
// Usage: node scripts/admin-browser.mjs [base]
// PW_HEADLESS=1 takes one screenshot of /admin/products and exits (for checks).
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = (process.argv[2] ?? "http://127.0.0.1:4321").replace(/\/$/, "");
const email = process.env.ADMIN_DEV_EMAIL ?? "developer@example.test";

const context = await chromium.launchPersistentContext("", {
  channel: process.env.PW_CHANNEL ?? "chrome",
  headless: process.env.PW_HEADLESS === "1",
  viewport: { width: 1280, height: 900 },
  extraHTTPHeaders: { "X-Norstar-Dev-Admin": email },
});

if (process.env.PW_HEADLESS === "1") {
  const page = await context.newPage();
  const response = await page.goto(`${base}/admin/products`, { waitUntil: "domcontentloaded" });
  console.log(`admin products — status ${response?.status()}`);
  await mkdir("artifacts/verification/product-admin", { recursive: true });
  await page.screenshot({ path: "artifacts/verification/product-admin/dev-browser.png" });
  await context.close();
} else {
  const page = await context.newPage();
  await page.goto(`${base}/admin/products`, { waitUntil: "domcontentloaded" });
  console.log(`Browsing ${base}/admin with dev admin ${email}. Close the window to exit.`);
  await new Promise((resolve) => context.on("close", resolve));
}
