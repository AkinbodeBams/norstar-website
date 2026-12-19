#!/usr/bin/env node
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = (process.argv[2] ?? "http://127.0.0.1:4323").replace(/\/$/, "");
const out = "artifacts/verification/product-admin";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome", headless: true });
const errors = [];

for (const width of [390, 768, 1440]) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    extraHTTPHeaders: { "X-Norstar-Dev-Admin": "developer@example.test" },
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${width}: ${error.message}`));
  page.on("console", (message) => {
    // Pre-existing missing Standards poster, outside the product admin scope.
    const location = JSON.stringify(message.location());
    const knownMissing = location.includes("standard-3-900.webp") || location.includes("/favicon.ico");
    if (message.type() === "error" && !knownMissing) errors.push(`${width}: ${message.text()} @ ${location}`);
  });

  for (const [name, path] of [
    ["products", "/admin/products"],
    ["categories", "/admin/categories"],
    ["colours", "/admin/colours"],
    ["history", "/admin/history"],
    ["editor", "/admin/products/stone-dust-9inch"],
    ["new", "/admin/products/new"],
  ]) {
    const response = await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
    if (!response || response.status() !== 200) errors.push(`${width}/${name}: status ${response?.status()}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (overflow) errors.push(`${width}/${name}: horizontal overflow`);
    if (name === "products" && !(await page.locator("[data-product-row][data-status][data-effective]").count())) errors.push(`${width}: product status column missing`);
    if (name === "categories" && !(await page.locator("#admin-preview-data").count())) errors.push(`${width}: affected-product preview missing`);
    if (name === "history" && !(await page.locator(".change-actor").count())) errors.push(`${width}: actor history missing`);
    await page.screenshot({ path: `${out}/${width}-${name}.png`, fullPage: true });
  }

  const waitVisible = async (locator) => {
    try {
      await locator.waitFor({ state: "visible", timeout: 2000 });
      return true;
    } catch {
      return false;
    }
  };

  const modalPage = await context.newPage();
  await modalPage.goto(`${base}/admin/categories`, { waitUntil: "domcontentloaded" });
  const modal = modalPage.locator("[data-admin-form-dialog]");
  const confirmDialog = modalPage.locator("[data-admin-dialog]");
  const editTrigger = modalPage.locator("[data-admin-modal-open^='category-form-']").first();
  if (await editTrigger.count()) {
    await editTrigger.click();
    if (!(await waitVisible(modal))) errors.push(`${width}: category edit modal missing`);
    else {
      if (!(await modal.locator("form[data-admin-form]").isVisible())) errors.push(`${width}: category edit form missing from modal`);
      const nameInput = modal.locator("input[name='name']").first();
      await nameInput.fill(`${await nameInput.inputValue()} browser-check`);
      await modalPage.keyboard.press("Escape");
      if (!(await waitVisible(confirmDialog))) errors.push(`${width}: dirty modal discard confirmation missing`);
      else {
        await confirmDialog.locator("[data-dialog-cancel]").click();
        if (!(await modal.evaluate((dialog) => dialog.open))) errors.push(`${width}: cancel closed the form modal`);
        await modalPage.keyboard.press("Escape");
        if (!(await waitVisible(confirmDialog))) errors.push(`${width}: second discard confirmation missing`);
        else {
          await confirmDialog.locator("[data-dialog-confirm]").click();
          if (await modal.evaluate((dialog) => dialog.open)) errors.push(`${width}: modal did not close after discard`);
        }
      }
    }
  } else errors.push(`${width}: category edit trigger missing`);

  await modalPage.goto(`${base}/admin/categories?create=category`, { waitUntil: "domcontentloaded" });
  if (!(await waitVisible(modal))) errors.push(`${width}: ?create=category did not open the modal`);
  else {
    await modal.locator("[data-admin-modal-close]").click();
    if (await modal.evaluate((dialog) => dialog.open)) errors.push(`${width}: modal close button failed`);
  }

  const gradeTrigger = modalPage.locator("[data-admin-modal-open='new-grade-form'][data-modal-category]").first();
  if (await gradeTrigger.count()) {
    await gradeTrigger.click();
    if (!(await waitVisible(modal))) errors.push(`${width}: add-grade-here modal missing`);
    else {
      const expected = await gradeTrigger.getAttribute("data-modal-category");
      const selected = await modal.locator("select[name='categoryId']").inputValue();
      if (selected !== expected) errors.push(`${width}: contextual grade category not preselected`);
      await modal.locator("[data-admin-modal-close]").click();
    }
  } else errors.push(`${width}: contextual add-grade trigger missing`);
  await modalPage.close();

  const productPage = await context.newPage();
  await productPage.goto(`${base}/admin/products`, { waitUntil: "domcontentloaded" });
  const categoryGroups = await productPage.locator("[data-product-category]").count();
  const gradeGroups = await productPage.locator("[data-product-grade]").count();
  if (!categoryGroups) errors.push(`${width}: product category hierarchy missing`);
  if (!gradeGroups) errors.push(`${width}: product grade hierarchy missing`);
  await productPage.fill("#filter-q", "zzz-no-match");
  const visibleRows = await productPage.locator("[data-product-row]:not([hidden])").count();
  const visibleGroups = await productPage.locator("[data-product-group]:not([hidden])").count();
  const emptyVisible = await productPage.locator("[data-products-empty]").isVisible();
  if (visibleRows || visibleGroups || !emptyVisible) errors.push(`${width}: hierarchy filters left ${visibleGroups} groups and ${visibleRows} rows visible`);
  await productPage.locator("[data-filters-reset]").click();
  if (await productPage.locator("[data-product-group][hidden]").count()) errors.push(`${width}: clearing filters did not restore groups`);
  await productPage.close();

  const overview = await context.newPage();
  await overview.goto(`${base}/admin`, { waitUntil: "domcontentloaded" });
  if ((await overview.locator(".admin-quick-actions a").count()) !== 4) errors.push(`${width}: dashboard quick actions incomplete`);
  await overview.close();

  const editor = await context.newPage();
  await editor.goto(`${base}/admin/products/stone-dust-9inch`, { waitUntil: "networkidle" });
  const override = editor.locator('[name="nameOverride"]');
  if (await override.count()) {
    await override.fill("Review block");
    const submit = editor.locator('button[type="submit"]').first();
    await submit.click();
    if (!(await editor.locator("dialog[open]").count())) errors.push(`${width}: save confirmation dialog missing`);
    await editor.keyboard.press("Escape");
  }

  const home = await context.newPage();
  await home.goto(base, { waitUntil: "domcontentloaded" });
  if (!(await home.locator("[data-product-title]").first().textContent())?.includes("Standard Grade Block")) errors.push(`${width}: public range title missing`);
  await home.screenshot({ path: `${out}/${width}-home.png`, fullPage: false });

  await context.close();
}
await browser.close();
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("Product admin UI and public range checks passed at 390, 768 and 1440.");
