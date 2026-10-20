// Load checks for the Meet story (continuous edition), on a real GPU:
//  1. Slow load (Slow 4G + 4× CPU via CDP): DOM sampled every 100 ms from navigation; never more
//     than one caption visible, no still <img> before the tier is known, none left once live.
//  2. Landing mid-story (reload at 25/50/75/100 % of the track, and anchor jumps): at the first
//     live frame the view's progress matches the scroll position and the stage shows the scene.
//  3. Header, hero, range and footer links land on their sections; Find us sits above the form.
//  4. Static tier (?tier=static) crossfades the stills.
// node scripts/verify-load.mjs [base] → artifacts/verification/load/report.json
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:4326";
const only = process.env.ONLY ?? ""; // e.g. ONLY=reload,links: run just those parts
const out = "artifacts/verification/load";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const report = { base, when: new Date().toISOString(), runs: [], failures: [] };
const fail = (msg) => { report.failures.push(msg); console.log("FAIL", msg); };

// Runs in the page before its modules: records the first live frame of the story.
const probe = () => {
  window.__samples = [];
  const visibleCaptions = () => [...document.querySelectorAll("[data-story] [data-line]")].filter((li) => {
    const cs = getComputedStyle(li), r = li.getBoundingClientRect();
    return cs.visibility !== "hidden" && +cs.opacity > 0.05 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  }).length;
  const stillsShown = () => [...document.querySelectorAll(".story-beat")].filter((i) => +getComputedStyle(i).opacity > 0.05 && getComputedStyle(i).display !== "none").length;
  const expected = () => {
    const t = document.querySelector(".story-track");
    if (!t) return 0;
    const r = t.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / Math.max(1, t.offsetHeight - innerHeight)));
  };
  const alphaOf = async (url) => {
    const img = new Image(); img.src = url; await img.decode();
    const c = new OffscreenCanvas(img.width, img.height), g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    let solid = 0;
    for (let k = 3; k < d.length; k += 16) if (d[k] > 128) solid++;
    return solid / (d.length / 16);
  };
  window.__check = { visibleCaptions, stillsShown, expected, alphaOf };
  const t0 = performance.now();
  const sample = () => {
    if (!document.body) return;
    // Stylesheets are render-blocking: before they load nothing is painted, so nothing to judge.
    if (![...document.querySelectorAll("link[rel=stylesheet]")].every((l) => l.sheet)) return;
    window.__samples.push({ t: Math.round(performance.now() - t0), captions: visibleCaptions(), stills: document.querySelectorAll(".story-beat").length, stillsShown: stillsShown(), enhanced: document.querySelector("[data-story]")?.dataset.enhanced === "true", y: Math.round(scrollY), active: [...document.querySelectorAll("[data-story] [data-line]")].map((l) => l.dataset.active === "true" ? 1 : 0).join(""), tier: document.documentElement.dataset.tier ?? null, live: document.querySelector("[data-story]")?.dataset.live === "true" });
  };
  setInterval(sample, 100);
  document.addEventListener("DOMContentLoaded", () => {
    sample();
    const s = document.querySelector("[data-story]");
    if (!s) return;
    new MutationObserver(() => {
      if (s.dataset.live === "true" && !window.__firstLive) {
        // Synchronously, in the task that marks the view live: what it shows right now.
        const st = window.__story?.state();
        const url = window.__story?.snapshot();
        window.__firstLive = { expected: expected(), state: st, captions: visibleCaptions(), meet: getComputedStyle(document.querySelector("[data-story-meet]")).visibility, url };
      }
    }).observe(s, { attributes: true, attributeFilter: ["data-live"] });
  });
};

async function newPage(viewport, mobile) {
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(probe);
  return { page, errors };
}
const trackY = (page, p) => page.evaluate((pp) => { const t = document.querySelector(".story-track"); return Math.round(t.getBoundingClientRect().top + scrollY + pp * (t.offsetHeight - innerHeight)); }, p);
const settleLive = (page, ms = 60000) => page.waitForFunction(() => window.__firstLive, null, { timeout: ms });

for (const [name, viewport, mobile] of [["1440", { width: 1440, height: 900 }, false], ["390", { width: 390, height: 844 }, true]]) {
  // ---------- 1. Slow load ----------
  if (!only || only.includes("slow")) {
    const { page, errors } = await newPage(viewport, mobile);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 562.5, downloadThroughput: (1.4 * 1024 * 1024) / 8 * 0.9, uploadThroughput: (675 * 1024) / 8 * 0.9 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.goto(`${base}/?debug`, { waitUntil: "commit" });
    await page.waitForLoadState("load", { timeout: 180000 });
    await page.waitForTimeout(1500);
    // Into the story so it starts: scroll to 30 % of the track.
    await page.evaluate((y) => window.scrollTo(0, y), await trackY(page, 0.3));
    await settleLive(page, 180000).catch(() => fail(`${name} slow: story never went live`));
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => ({ samples: window.__samples, tier: document.documentElement.dataset.tier, after: { stills: document.querySelectorAll(".story-beat").length, captions: window.__check.visibleCaptions() } }));
    const maxCaptions = Math.max(...r.samples.map((s) => s.captions));
    const beforeTier = r.samples.filter((s) => !s.tier && s.stills > 0).length;
    if (maxCaptions > 1) fail(`${name} slow: ${maxCaptions} captions visible at once (first at ${r.samples.find((s) => s.captions > 1).t} ms)`);
    if (beforeTier) fail(`${name} slow: still images in the DOM before the tier was known (${beforeTier} samples)`);
    if (r.tier !== "static" && r.after.stills) fail(`${name} slow: ${r.after.stills} still image(s) left in the DOM after the live view (tier ${r.tier})`);
    if (errors.length) fail(`${name} slow: console errors ${errors.join(" | ")}`);
    const multi = r.samples.filter((s) => s.captions > 1);
    report.runs.push({ name: `${name} slow load`, tier: r.tier, maxCaptions, beforeTier, after: r.after, samples: r.samples.length, multi: multi.slice(0, 5), errors });
    await page.close();
  }

  // ---------- 2. Landing mid-story (reload with the scroll restored) ----------
  for (const p of !only || only.includes("reload") ? [0.25, 0.5, 0.75, 1.0] : []) {
    const { page, errors } = await newPage(viewport, mobile);
    await page.goto(`${base}/?debug`, { waitUntil: "load" });
    const y = await trackY(page, p);
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(400);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.reload({ waitUntil: "load" });
    let fl;
    try { await settleLive(page); fl = await page.evaluate(() => window.__firstLive); } catch { fail(`${name} reload ${p}: story never went live`); await page.close(); continue; }
    const solid = fl.url ? await page.evaluate((u) => window.__check.alphaOf(u), fl.url) : -1; // -1: no debug hook (older build)
    // Time after the load event with neither a still nor the live view on screen.
    const blankMs = await page.evaluate(() => { const lt = performance.getEntriesByType("navigation")[0].loadEventEnd; return window.__samples.filter((s) => s.t > lt && !s.live && !s.stillsShown).length * 100; });
    const liveMs = await page.evaluate(() => window.__samples.find((s) => s.live)?.t ?? null);
    const timing = await page.evaluate(() => ({ load: Math.round(performance.getEntriesByType("navigation")[0].loadEventEnd), tier: window.__samples.find((s) => s.tier)?.t ?? null, still: window.__samples.find((s) => s.stillsShown)?.t ?? null }));
    if (blankMs > 500) fail(`${name} reload ${p}: ${blankMs} ms with an empty story stage before the live view`);
    await page.screenshot({ path: `${out}/${name}-reload-${p * 100}.png` });
    const off = Math.abs((fl.state?.cur ?? -9) - fl.expected);
    const minSolid = p >= 1 ? 0.002 : 0.02;
    if (fl.state && off > 0.03) fail(`${name} reload ${p}: first live frame at progress ${fl.state?.cur?.toFixed(3)}, page at ${fl.expected.toFixed(3)}`);
    if (solid >= 0 && solid < minSolid) fail(`${name} reload ${p}: first live frame nearly empty (${(solid * 100).toFixed(2)} % scene pixels)`);
    if (fl.captions > 1) fail(`${name} reload ${p}: ${fl.captions} captions visible`);
    if (p > 0.12 && fl.meet !== "hidden") fail(`${name} reload ${p}: Meet copy visible mid-story`);
    report.runs.push({ name: `${name} reload ${p}`, expected: +fl.expected.toFixed(3), cur: fl.state?.cur, blankMs, liveMs, timing, solid: +solid.toFixed(4), captions: fl.captions, errors });
    await page.close();
  }

  // ---------- 3. Links (from the top, after a first interaction) ----------
  if (!only || only.includes("links")) {
    const { page, errors } = await newPage(viewport, mobile);
    await page.goto(`${base}/`, { waitUntil: "load" });
    const order = await page.evaluate(() => [...document.querySelectorAll("main > section, main > *[id]")].map((s) => s.id).filter(Boolean));
    if (order.indexOf("find-us") < 0 || order.indexOf("find-us") > order.indexOf("enquiry")) fail(`${name}: Find us is not above the enquiry (${order.join(", ")})`);
    const links = [
      [".hero a[href='#enquiry']", "enquiry"],
      ["[data-product-enquiry]", "enquiry"],
      ...(mobile ? [] : [[".site-nav a[href$='#meet-blockforge']", "meet-blockforge"], [".site-nav a[href$='#product-range']", "product-range"], [".site-nav a[href$='#norstar']", "norstar"], [".header-enquiry", "enquiry"]]),
      ["footer a[href$='#enquiry']", "enquiry"],
    ];
    for (const [sel, id] of links) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(600);
      const el = page.locator(sel).first();
      if (!(await el.count())) { fail(`${name}: link ${sel} not found`); continue; }
      await el.evaluate((a) => a.click());
      await page.waitForTimeout(4500);
      const top = await page.evaluate((i) => Math.round(document.getElementById(i).getBoundingClientRect().top), id);
      const ok = top >= 0 && top < 200; // Lenis lands sections a header height below the top
      if (!ok) fail(`${name}: ${sel} left #${id} at ${top}px from the top`);
      report.runs.push({ name: `${name} link ${sel}`, id, top, ok });
    }
    // From another page: the EPC page's enquiry link loads the home page at #enquiry.
    await page.goto(`${base}/epc/`, { waitUntil: "load" });
    await page.locator(".epc-contact a[href$='#enquiry']").first().evaluate((a) => a.click());
    await page.waitForURL(/#enquiry$/);
    await page.waitForLoadState("load");
    await page.waitForTimeout(4500);
    {
      const top = await page.evaluate(() => Math.round(document.getElementById("enquiry").getBoundingClientRect().top));
      const ok = top >= 0 && top < 200;
      if (!ok) fail(`${name}: /epc/ → /#enquiry left #enquiry at ${top}px from the top`);
      report.runs.push({ name: `${name} link /epc/ → /#enquiry`, top, ok });
    }
    await page.screenshot({ path: `${out}/${name}-enquiry-link.png` });
    if (errors.length) fail(`${name} links: console errors ${errors.join(" | ")}`);
    await page.close();
  }

  // ---------- 4. Static tier ----------
  if (!only || only.includes("static")) {
    const { page } = await newPage(viewport, mobile);
    await page.goto(`${base}/?tier=static`, { waitUntil: "load" });
    await page.evaluate(async (y) => { window.scrollTo(0, y); }, await trackY(page, 0.5));
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => ({ stills: document.querySelectorAll(".story-beat").length, shown: window.__check.stillsShown(), captions: window.__check.visibleCaptions() }));
    if (!r.stills || !r.shown) fail(`${name} static: stills not shown (${JSON.stringify(r)})`);
    if (r.captions > 1) fail(`${name} static: ${r.captions} captions visible`);
    await page.screenshot({ path: `${out}/${name}-static-50.png` });
    report.runs.push({ name: `${name} static tier`, ...r });
    await page.close();
  }
}

await browser.close();
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(report.failures.length ? `${report.failures.length} failure(s)` : "All load checks passed");
process.exit(report.failures.length ? 1 : 0);
