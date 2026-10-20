// Bakes the procedural concrete textures (texture-recipes.ts: seeded, deterministic) to lossless
// image files, so the page loads them instead of painting them at run time (seconds of
// rate-limited painting on the GPU process, which held the story back on a first visit).
// Runs the site's own recipe code in a browser via the dev server. Re-run after changing a recipe.
// node scripts/bake-textures.mjs [devBase]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
const base = process.argv[2] ?? "http://127.0.0.1:4326";
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(base + "/", { waitUntil: "domcontentloaded" });
const out = await page.evaluate(async () => {
  const m = await import("/src/scripts/catalogue/texture-recipes.ts");
  const steps = m.paintSteps((n) => { const c = new OffscreenCanvas(n, n); return [c, c.getContext("2d")]; });
  let r = steps.next(); while (!r.done) r = steps.next();
  const res = {};
  for (const k of m.TEXTURE_KEYS) {
    const c = r.value[k];
    for (const type of ["image/png"]) {
      const b = await c.convertToBlob({ type });
      const buf = new Uint8Array(await b.arrayBuffer());
      let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      res[`${k}.${type.split("/")[1]}`] = btoa(s);
    }
  }
  return res;
});
mkdirSync("artifacts/verification/textures", { recursive: true });
// PNG (lossless) → lossless WebP in public/textures, which geometry.ts loads.
mkdirSync("public/textures", { recursive: true });
for (const [name, b64] of Object.entries(out)) {
  const png = `artifacts/verification/textures/${name}`, webp = `public/textures/${name.replace(".png", ".webp")}`;
  writeFileSync(png, Buffer.from(b64, "base64"));
  execFileSync(ffmpeg.path, ["-y", "-loglevel", "error", "-i", png, "-c:v", "libwebp", "-lossless", "1", "-compression_level", "6", webp]);
  console.log(webp);
}
await browser.close();
