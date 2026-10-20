// Background continuity check (continuous edition). Samples the page background on a real GPU:
//  1. Across every section boundary: a strip just above and just below the boundary line, in
//     the left gutter (no copy there), median per strip so stray particles don't count.
//  2. At fixed screen points before, at the start, middle and end of the Meet story, in the gap
//     into Standards and in Standards: the same points must read the same colour every time
//     (no shift when the 3D story ends).
// Reports RGB, the difference from the --bg token (#03173a) and pass/fail (ΔE-ish: max channel
// difference ≤ 3/255 between paired samples).
// node scripts/verify-background.mjs [base] [tier] [width] [height]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import ffmpeg from "@ffmpeg-installer/ffmpeg";

const [base = "http://127.0.0.1:4326", tier = "medium", W = "1440", H = "900"] = process.argv.slice(2);
const width = +W, height = +H, out = "artifacts/verification/continuous/background";
mkdirSync(out, { recursive: true });
const TOKEN = [3, 23, 58];
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width, height } });
await page.goto(`${base}/?tier=${tier}`, { waitUntil: "load" });
await page.waitForTimeout(3000);

async function grab(name) {
  const png = `${out}/${width}-${tier}-${name}.png`;
  await page.screenshot({ path: png });
  const raw = execFileSync(ffmpeg.path, ["-loglevel", "error", "-i", png, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 64 * 1024 * 1024 });
  return (x0, x1, y0, y1) => {
    const r = [], g = [], b = [];
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 3;
      r.push(raw[i]); g.push(raw[i + 1]); b.push(raw[i + 2]);
    }
    const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
    return [med(r), med(g), med(b)];
  };
}
const diff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const scrollTo = async (y, wait = 2500) => { await page.evaluate((t) => window.scrollTo(0, t), y); await page.waitForTimeout(wait); };
const report = { boundaries: [], timeline: [], tier, width, height };

// 1. Section boundaries (hero → story → standards → range → … → footer).
const edges = await page.evaluate(() => [...document.querySelectorAll("[data-hero], main > section, footer")].map((s) => ({ id: s.id || s.tagName.toLowerCase(), bottom: s.getBoundingClientRect().bottom + scrollY })));
for (const e of edges.slice(0, -1)) {
  await scrollTo(e.bottom - height / 2);
  const at = await grab(`edge-${e.id}`);
  const y = Math.round(await page.evaluate((b) => b - scrollY, e.bottom));
  const above = at(8, 64, y - 40, y - 8), below = at(8, 64, y + 8, y + 40);
  report.boundaries.push({ after: e.id, above, below, delta: diff(above, below), fromToken: diff(below, TOKEN), pass: diff(above, below) <= 3 });
}

// 2. Same screen points over time.
const story = await page.evaluate(() => { const t = document.querySelector(".story-track"); return { top: t.getBoundingClientRect().top + scrollY, span: t.offsetHeight - innerHeight }; });
const proof = await page.evaluate(() => document.querySelector("#standards").getBoundingClientRect().top + scrollY);
// Gutters only (no copy, no 3D there): the samples read the page background itself.
const points = [["top-left", 8, 64, 90, 140], ["mid-left", 8, 64, 300, 600], ["bottom-left", 8, 64, height - 60, height - 10], ["bottom-right", width - 64, width - 8, height - 60, height - 10]];
const moments = [["above story", story.top - height * 0.05], ["story start", story.top], ["story middle", story.top + story.span * 0.5], ["story end", story.top + story.span], ["gap to Standards", proof - height * 0.5], ["Standards", proof + 10]];
let first;
for (const [name, y] of moments) {
  // Walk in steps so the story eases as it would for a reader.
  const from = await page.evaluate(() => scrollY);
  for (let k = 1; k <= 5; k++) await scrollTo(from + ((y - from) * k) / 5, 150);
  await page.waitForTimeout(2500);
  const at = await grab(name.replace(/\W+/g, "-"));
  const samples = Object.fromEntries(points.map(([n, ...r]) => [n, at(...r)]));
  first ??= samples;
  const worst = Math.max(...points.map(([n]) => diff(samples[n], first[n])));
  report.timeline.push({ moment: name, samples, maxShiftFromFirst: worst, pass: worst <= 3 });
}
writeFileSync(`${out}/${width}-${tier}-report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
await browser.close();
