// Strength and standards pictures: assets/standards/standard-N.(jpg|jpeg|png|webp), N = 1–6 in
// the order of src/content/standards.ts, → public/media/standards/standard-N-{1600,900}.webp.
// node scripts/prepare-standards-images.mjs
import sharp from "sharp";
import { mkdirSync, readdirSync } from "node:fs";

const src = "assets/standards", out = "public/media/standards";
mkdirSync(out, { recursive: true });
for (const f of readdirSync(src).filter((f) => /^standard-[1-6]\.(jpe?g|png|webp)$/i.test(f)).sort()) {
  const n = f.match(/standard-(\d)/)[1];
  // 4:3, centre crop: the page fades the edges, so the subject should sit in the middle.
  for (const w of [1600, 900]) {
    await sharp(`${src}/${f}`).rotate().resize(w, Math.round((w * 3) / 4), { fit: "cover", position: "attention" }).webp({ quality: 80, alphaQuality: 90 }).toFile(`${out}/standard-${n}-${w}.webp`);
  }
  console.log(`standard-${n} ← ${f}`);
}
