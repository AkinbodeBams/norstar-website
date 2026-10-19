// Turns the Higgsfield/Kling Meet BlockForge film into scroll frames.
// Usage: node scripts/prepare-meet-film.mjs <video.mp4>
// Output: public/media/meet/{d,m}/f###.webp (every frame; 1280 w desktop, 720 w mobile),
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
run(["-an", "-vf", "scale=1280:-2:flags=lanczos", "-c:v", "libwebp", "-quality", "68", "-compression_level", "5", `${out}/d/f%03d.webp`]);
run(["-an", "-vf", "scale=720:-2:flags=lanczos", "-c:v", "libwebp", "-quality", "64", "-compression_level", "5", `${out}/m/f%03d.webp`]);
run(["-frames:v", "1", "-vf", "scale=1600:-2:flags=lanczos", "-c:v", "libwebp", "-quality", "86", `${out}/first.webp`]);
execFileSync(ffmpeg, ["-v", "error", "-y", "-sseof", "-0.05", "-i", src, "-frames:v", "1", "-vf", "scale=1600:-2:flags=lanczos", "-c:v", "libwebp", "-quality", "86", `${out}/last.webp`]);
const frames = readdirSync(`${out}/d`).filter((f) => f.endsWith(".webp")).length;
writeFileSync(`${out}/meta.json`, JSON.stringify({ frames, width: w, height: h, source: src.split(/[\\/]/).pop() }, null, 2));
console.log(`Prepared ${frames} frames (${w}×${h}) in ${out}`);
