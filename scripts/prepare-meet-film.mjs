// Turns the Higgsfield/Kling Meet BlockForge film into scroll frames.
// Usage: node scripts/prepare-meet-film.mjs <video.mp4>
// Output: public/media/meet/{d,m}/f###.webp (every frame; full width ≤1920 desktop, 960 w mobile),
//         public/media/meet/first.webp, last.webp, and meta.json { frames, width, height }.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ffmpeg = require("@ffmpeg-installer/ffmpeg").path;
const ffprobe = require("@ffprobe-installer/ffprobe").path;
const src = process.argv[2];
if (!src) throw new Error("Usage: node scripts/prepare-meet-film.mjs <video.mp4>");

const [w, h] = execFileSync(ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", src]).toString().trim().split(",").map(Number);
const out = "public/media/meet";
rmSync(out, { recursive: true, force: true });
for (const d of ["d", "m"]) mkdirSync(`${out}/${d}`, { recursive: true });
const run = (args) => execFileSync(ffmpeg, ["-v", "error", "-y", "-i", src, ...args]);
// Desktop keeps the film's full width (q76 matches the hero film's sharpness); mobile 960 w.
run(["-an", "-vf", `scale=${Math.min(1920, w)}:-2:flags=lanczos`, "-c:v", "libwebp", "-quality", "76", `${out}/d/f%03d.webp`]);
run(["-an", "-vf", "scale=960:-2:flags=lanczos", "-c:v", "libwebp", "-quality", "72", `${out}/m/f%03d.webp`]);
run(["-frames:v", "1", "-c:v", "libwebp", "-quality", "88", `${out}/first.webp`]);
execFileSync(ffmpeg, ["-v", "error", "-y", "-sseof", "-0.05", "-i", src, "-frames:v", "1", "-c:v", "libwebp", "-quality", "88", `${out}/last.webp`]);
const frames = readdirSync(`${out}/d`).filter((f) => f.endsWith(".webp")).length;
writeFileSync(`${out}/meta.json`, JSON.stringify({ frames, width: w, height: h, source: src.split(/[\\/]/).pop() }, null, 2));
console.log(`Prepared ${frames} frames (${w}×${h}) in ${out}`);
