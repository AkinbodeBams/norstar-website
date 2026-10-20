// Renders the static-fallback stills for the Meet story (continuous edition): one image per
// beat (STORY_BEATS in src/content/story.ts), from the HIGH tier on a real GPU. Each is the 3D
// scene alone, read back from the stage canvas (window.__story.still, capture mode only), so
// no headline, caption or page background can end up in a still; transparent background, WebP
// with alpha. Desktop 1600×900 → public/media/story/d, phone 720×1560 →
// public/media/story/m. Needs the dev server running.
// node scripts/capture-story-stills.mjs [base]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import ffmpeg from "@ffmpeg-installer/ffmpeg";

const base = process.argv[2] ?? "http://127.0.0.1:4326";
const BEATS = [0.0, 0.1, 0.3, 0.45, 0.6, 0.79, 0.88, 1.0]; // keep in step with STORY_BEATS
const tmp = "artifacts/verification/continuous/stills-png";
mkdirSync(tmp, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });

for (const [dir, viewport, dpr, mobile] of [["d", { width: 1600, height: 900 }, 1, false], ["m", { width: 412, height: 892 }, 1.75, true]]) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  // Before the page's modules run (they read it): capture mode, no smooth-scroll layer.
  await page.addInitScript(() => document.addEventListener("readystatechange", () => document.documentElement.setAttribute("data-capture", ""), { once: true }));
  await page.goto(`${base}/?tier=high`, { waitUntil: "load" });
  // At the top of the track (so the story view owns the stage), then wait for the live view.
  await page.evaluate(() => { const t = document.querySelector(".story-track"); window.scrollTo(0, t.getBoundingClientRect().top + scrollY + 2); });
  await page.waitForFunction(() => document.querySelector("[data-story]")?.dataset.live === "true" && window.__story?.still, null, { timeout: 120000 });
  for (const [i, p] of BEATS.entries()) {
    // The scene alone, read back from the stage canvas in the same task it is drawn: no page
    // HTML, copy or background can be in it. Twice: the first lets shadow maps settle.
    await page.evaluate((pp) => window.__story.still(pp), p);
    await page.waitForTimeout(500);
    const url = await page.evaluate((pp) => window.__story.still(pp), p);
    // Checks: no opaque page fill (corners not all solid, most pixels clear), and a scene in it.
    const chk = await page.evaluate(async (u) => {
      const img = new Image(); img.src = u; await img.decode();
      const c = new OffscreenCanvas(img.width, img.height), g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data, W = img.width, H = img.height;
      const a = (x, y) => d[(y * W + x) * 4 + 3];
      let clear = 0, solid = 0;
      for (let k = 3; k < d.length; k += 4) { if (d[k] === 0) clear++; else if (d[k] > 200) solid++; }
      return { corners: [a(0, 0), a(W - 1, 0), a(0, H - 1), a(W - 1, H - 1)], clear: clear / (W * H), solid: solid / (W * H) };
    }, url);
    if (chk.corners.every((v) => v > 128) || chk.clear < 0.05 || chk.solid < 0.002) throw new Error(`${dir} beat ${i}: not a clean transparent scene still ${JSON.stringify(chk)}`);
    const png = `${tmp}/${dir}-beat-${i}.png`;
    writeFileSync(png, Buffer.from(url.split(",")[1], "base64"));
    const out = `public/media/story/${dir}/beat-${i}.webp`;
    rmSync(out, { force: true });
    execFileSync(ffmpeg.path, ["-y", "-loglevel", "error", "-i", png, "-c:v", "libwebp", "-pix_fmt", "yuva420p", "-quality", "82", "-compression_level", "6", out]);
    console.log(out, chk);
  }
  await page.close();
}
await browser.close();
