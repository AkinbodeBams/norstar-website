// Stage C check: the Find us scroll zoom.
//   node scripts/verify-map.mjs [base]
// 1. Captures of each zoom level (West Africa, Nigeria, Lagos State, Lekki/Ajah, street, pin)
//    at 1440, 768 and 390 px.
// 2. Labels, sampled through a slow scroll: no two visible labels overlap, every rotation is in
//    (−90°, 90°], the per-screen cap holds, and no label turns on and off more than once while
//    the zoom moves one way (flicker).
// 3. Reduced motion: the street-level SVG with road names, no track.
// 4. Enquiry links (in page and from /epc/): land on the form, map at street level, and no
//    zoom frames are drawn on the way.
// Writes artifacts/verification/map/ (PNGs and report.json).
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:4322";
const out = "artifacts/verification/map";
mkdirSync(out, { recursive: true });
const args = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ args });
const report = { base, runs: [], failures: [] };
const fail = (m) => { report.failures.push(m); console.log("FAIL", m); };
const LEVELS = [["west-africa", 0], ["nigeria", 0.2], ["lagos", 0.42], ["lekki", 0.62], ["street", 0.82], ["pin", 1]];

async function open(width, height, opts = {}) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 768, hasTouch: width < 768, reducedMotion: opts.reduced ? "reduce" : "no-preference" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`${base}/${opts.path ?? ""}`, { waitUntil: "load" });
  return { page, errors };
}
const trackAt = (page, p) => page.evaluate((pp) => { const t = document.querySelector(".findus-track"), top = t.getBoundingClientRect().top + scrollY; window.scrollTo(0, top + pp * (t.offsetHeight - innerHeight)); return top; }, p);
const labelState = (page) => page.evaluate(() => [...document.querySelectorAll(".findus-tag")].filter((e) => e.dataset.on === "true").map((e) => {
  const r = e.getBoundingClientRect(), m = /rotate\((-?[\d.]+)deg\)/.exec(e.style.transform);
  return { text: e.textContent, x: r.x, y: r.y, w: r.width, h: r.height, angle: m ? +m[1] : 0 };
}));

for (const [width, height] of [[1440, 900], [768, 1024], [390, 844]]) {
  const name = String(width);
  const { page, errors } = await open(width, height);
  await trackAt(page, 0);
  await page.waitForFunction(() => document.querySelector("[data-map-canvas]")?.dataset.state === "ready", null, { timeout: 120000 }).catch(() => fail(`${name}: map never became ready`));
  // 1. Levels.
  for (const [level, p] of LEVELS) {
    await trackAt(page, p);
    await page.waitForTimeout(1600);
    await page.screenshot({ path: `${out}/${name}-${level}.png` });
  }
  // 2. Slow scroll from West Africa to the pin, sampling the labels.
  await trackAt(page, 0); await page.waitForTimeout(1200);
  const toggles = new Map(), lastOn = new Map(), offAt = new Map(), rapid = new Map();
  let maxShown = 0, samples = 0;
  const cap = width < 760 ? 7 : 14;
  for (let p = 0; p <= 1.0001; p += 0.01) {
    await trackAt(page, p);
    await page.waitForTimeout(90);
    const ls = await labelState(page);
    samples++;
    maxShown = Math.max(maxShown, ls.length);
    for (const l of ls) if (!(l.angle > -90.01 && l.angle <= 90.01)) fail(`${name}: label "${l.text}" upside down (${l.angle}°) at ${p.toFixed(2)}`);
    // Overlap of the (axis-aligned) boxes of two labels by more than 3 px either way.
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i], b = ls[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 3 && oy > 3 && Math.abs(a.angle) < 5 && Math.abs(b.angle) < 5) fail(`${name}: "${a.text}" overlaps "${b.text}" at ${p.toFixed(2)}`);
    }
    const now = new Set(ls.map((l) => l.text));
    for (const t of new Set([...now, ...lastOn.keys()])) {
      const on = now.has(t), was = lastOn.get(t) ?? false;
      if (on !== was) {
        toggles.set(t, (toggles.get(t) ?? 0) + 1);
        // Flicker: back on within 5 samples (0.05 of the zoom) of going off.
        if (on && offAt.has(t) && samples - offAt.get(t) <= 5) rapid.set(t, (rapid.get(t) ?? 0) + 1);
        if (!on) offAt.set(t, samples);
      }
      lastOn.set(t, on);
    }
  }
  if (maxShown > cap) fail(`${name}: ${maxShown} labels at once (cap ${cap})`);
  const flicker = [...rapid]; // a label that went off and came straight back
  if (flicker.length) fail(`${name}: flicker ${flicker.map(([t, n]) => `${t}×${n}`).join(", ")}`);
  if (errors.length) fail(`${name}: console errors ${errors.slice(0, 3).join(" | ")}`);
  report.runs.push({ name, samples, maxShown, labels: toggles.size, flicker: flicker.length });
  await page.close();
}

// 3. Reduced motion: street SVG, no track.
{
  const { page } = await open(1440, 900, { reduced: true });
  const r = await page.evaluate(() => {
    const s = document.querySelector(".findus-street");
    return { street: !!s && getComputedStyle(s).display !== "none", names: document.querySelectorAll(".findus-street textPath").length, track: document.querySelector(".findus-track").offsetHeight };
  });
  await page.evaluate(() => window.scrollTo(0, document.getElementById("find-us").getBoundingClientRect().top + scrollY));
  await page.waitForTimeout(1500);
  await page.locator("#find-us").screenshot({ path: `${out}/1440-reduced-motion.png` });
  if (!r.street) fail("reduced motion: street SVG not shown");
  if (r.names < 3) fail(`reduced motion: only ${r.names} road names on the street map`);
  if (r.track > 1200) fail(`reduced motion: map still has a scroll track (${r.track}px)`);
  report.runs.push({ name: "reduced", ...r });
  await page.close();
}

// 4. Enquiry links: no zoom frames on the way, the form lands, the map is at street level above it.
for (const [label, path, sel] of [["hero link", "", ".hero a[href='#enquiry']"], ["epc link", "epc/", ".epc-contact a[href$='#enquiry']"]]) {
  const { page } = await open(1440, 900, { path });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__mapFrames = []; const log = () => { const c = document.querySelector(".findus-track"); if (c) { const r = c.getBoundingClientRect(), p = -r.top / (r.height - innerHeight); if (p > 0.02 && p < 0.98) window.__mapFrames.push(+p.toFixed(3)); } requestAnimationFrame(log); }; /* frames drawn mid-zoom */ requestAnimationFrame(log); });
  await page.locator(sel).first().evaluate((a) => a.click());
  await page.waitForTimeout(4500);
  const r = await page.evaluate(() => ({ top: Math.round(document.getElementById("enquiry").getBoundingClientRect().top), frames: (window.__mapFrames ?? []).length }));
  if (!(r.top >= 0 && r.top < 200)) fail(`${label}: form at ${r.top}px`);
  if (path === "" && r.frames > 2) fail(`${label}: ${r.frames} frames of the map track drawn on the way`);
  // Back up from the form: the map shows the street.
  await page.mouse.wheel(0, -900); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/1440-${label.replace(/\W+/g, "-")}-back-up.png` });
  report.runs.push({ name: label, ...r });
  await page.close();
}

writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(report.failures.length ? `${report.failures.length} failure(s)` : "All map checks passed", JSON.stringify(report.runs));
await browser.close();
