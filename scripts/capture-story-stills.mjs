// Renders the static-fallback stills for the Meet story (continuous edition): one image per
// beat (STORY_BEATS in src/content/story.ts), from the HIGH tier on a real GPU, on a
// transparent background (so the page colour behind them is always the page's own), then
// encodes WebP with alpha. Desktop 1600×900 → public/media/story/d, phone 720×1560 →
// public/media/story/m. Needs the dev server running.
// node scripts/capture-story-stills.mjs [base]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import ffmpeg from "@ffmpeg-installer/ffmpeg";

const base = process.argv[2] ?? "http://127.0.0.1:4326";
const BEATS = [0.0, 0.1, 0.3, 0.45, 0.6, 0.79, 0.88, 1.0]; // keep in step with STORY_BEATS
const tmp = "artifacts/verification/continuous/stills-png";
mkdirSync(tmp, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });

for (const [dir, viewport, dpr, mobile] of [["d", { width: 1600, height: 900 }, 1, false], ["m", { width: 412, height: 892 }, 1.75, true]]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  // Before the page's modules run (they read it): no smooth-scroll layer during capture.
  await page.addInitScript(() => document.addEventListener("readystatechange", () => document.documentElement.setAttribute("data-capture", ""), { once: true }));
  await page.goto(`${base}/?tier=high`, { waitUntil: "load" });
  // Only the 3D stage: no page background, atmosphere, particles, header or copy.
  await page.addStyleTag({ content: `html, body { background: transparent !important; } .atmosphere, .ambient, .site-header, .story-overlay, .story-beats, main > section:not(#meet-blockforge), .hero, footer { visibility: hidden !important; } .stage3d { opacity: 1 !important; }` });
  const go = (p) => page.evaluate((pp) => { const t = document.querySelector(".story-track"); window.scrollTo(0, t.getBoundingClientRect().top + scrollY + pp * (t.offsetHeight - innerHeight)); }, p);
  await go(0.002);
  await page.waitForFunction(() => document.querySelector("[data-story]")?.dataset.live === "true", null, { timeout: 90000 });
  let last = 0;
  for (const [i, p] of BEATS.entries()) {
    // Walk there (the camera eases; the street builds in order).
    for (let k = 1; k <= 8; k++) { await go(last + ((p - last) * k) / 8); await page.waitForTimeout(150); }
    last = p;
    await page.waitForTimeout(3200);
    const png = `${tmp}/${dir}-beat-${i}.png`;
    await page.screenshot({ path: png, omitBackground: true });
    const out = `public/media/story/${dir}/beat-${i}.webp`;
    rmSync(out, { force: true });
    execFileSync(ffmpeg.path, ["-y", "-loglevel", "error", "-i", png, "-c:v", "libwebp", "-pix_fmt", "yuva420p", "-quality", "82", "-compression_level", "6", out]);
    console.log(out);
  }
  await page.close();
}
await browser.close();
