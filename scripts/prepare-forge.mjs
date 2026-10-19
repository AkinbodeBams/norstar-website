import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(root, "artifacts/forge-film");
const args = process.argv.slice(2);
assert(args.length >= 2 && args.length <= 3, "Usage: node scripts/prepare-forge.mjs <source.mp4> <ffmpeg.exe> [last-motion-frame]");
const source = resolve(args[0]);
const ffmpeg = resolve(args[1]);
assert(existsSync(source) && existsSync(ffmpeg), "Source and FFmpeg must exist");
assert(!source.startsWith(resolve(root, "public")), "Keep source outside public");
const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const save = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2), { flag: "wx" });
function run(params, binary = false) {
  const result = spawnSync(ffmpeg, ["-hide_banner", "-nostdin", "-n", ...params], {
    cwd: root, encoding: binary ? null : "utf8", maxBuffer: 128 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) throw new Error(result.error?.message || String(result.stderr));
  return result;
}
function inspect(file) {
  const { stderr } = run(["-i", file, "-map", "0:v:0", "-an", "-vf", "showinfo", "-f", "null", "-"]);
  const stream = stderr.match(/Video: (\w+).*?, (\w+)(?:\([^)]*\))?, (\d+)x(\d+).*?([\d.]+) fps/);
  assert(stream, `Cannot parse video stream: ${file}`);
  const frames = [...stderr.matchAll(/n:\s*(\d+) pts:\s*\d+ pts_time:([\d.]+).*?iskey:(\d) type:(\w)/g)]
    .map((m) => ({ frame: Number(m[1]), time: Number(m[2]), key: m[3] === "1", type: m[4] }));
  assert(frames.length > 0, "No decoded frames");
  return { codec: stream[1], pixelFormat: stream[2], width: +stream[3], height: +stream[4],
    fps: +stream[5], frames: frames.length, duration: frames.length / +stream[5],
    sizeBytes: statSync(file).size, sha256: hash(file), frameInfo: frames };
}
mkdirSync(dir, { recursive: true });
const info = inspect(source);
assert.equal(info.fps, 24, "Reviewed timing requires 24 fps");
const retained = resolve(dir, "source/forge-original.mp4");
mkdirSync(dirname(retained), { recursive: true });
if (!existsSync(retained)) copyFileSync(source, retained, 1);
assert.equal(hash(retained), info.sha256, "Preserved source mismatch");
const sheet = resolve(dir, "contact-sheet.webp");
if (!existsSync(sheet)) run(["-i", retained, "-vf", "fps=2:start_time=0,scale=320:180,tile=5x5", "-frames:v", "1", sheet]);
// All frames measured; image review remains sampled, not every frame manually viewed.
const raw = run(["-i", retained, "-vf", "scale=320:180,format=gray", "-f", "rawvideo", "-"], true).stdout;
const pixels = 320 * 180;
assert.equal(raw.length, info.frames * pixels);
const deltas = [];
for (let n = 1; n < info.frames; n++) {
  let sum = 0, changed = 0;
  for (let p = 0; p < pixels; p++) {
    const difference = Math.abs(raw[n * pixels + p] - raw[(n - 1) * pixels + p]);
    sum += difference;
    if (difference > 8) changed++;
  }
  deltas.push({ frame: n, time: n / info.fps, meanAbsoluteDelta: sum / pixels, changedFractionAbove8: changed / pixels });
}
const inspection = resolve(dir, "inspection.json");
if (!existsSync(inspection)) save(inspection, { source: { ...info, frameInfo: undefined },
  contactSheet: { path: sheet, columns: 5, sampleSeconds: Array.from({ length: 25 }, (_, n) => n / 2) }, deltas });
console.log(JSON.stringify({ source: { ...info, frameInfo: undefined }, lastMotionCandidate: deltas.filter((d) => d.meanAbsoluteDelta > 0.25 && d.changedFractionAbove8 > 0.001).at(-1) }, null, 2));
if (args[2] !== undefined) {
  const lastMotionFrame = Number(args[2]);
  assert(Number.isInteger(lastMotionFrame) && lastMotionFrame >= 0 && lastMotionFrame < info.frames, "Invalid last-motion-frame");
  const trimRequested = lastMotionFrame / info.fps + 0.3;
  const frameCount = Math.min(info.frames, Math.ceil(trimRequested * info.fps));
  const duration = frameCount / info.fps;
  const files = [resolve(root, "public/video/forge-1280.mp4"), resolve(root, "public/video/forge-854.mp4"),
    resolve(root, "public/images/forge-first.webp"), resolve(root, "public/images/forge-last.webp"), resolve(dir, "media.json")];
  assert(files.every((file) => !existsSync(file)), "Output exists; inspect existing files before replacement. Nothing overwritten.");
  const outputs = [];
  for (const [width, crf, budget, file] of [[1280, 24, 10_000_000, files[0]], [854, 26, 6_000_000, files[1]]]) {
    mkdirSync(dirname(file), { recursive: true });
    run(["-i", retained, "-frames:v", String(frameCount), "-an", "-vf", `scale=${width}:-2,setsar=1`,
      "-c:v", "libx264", "-preset", "slow", "-crf", String(crf), "-g", "2", "-keyint_min", "2",
      "-sc_threshold", "0", "-bf", "0", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
    const result = inspect(file);
    assert.equal(result.frames, frameCount);
    assert.equal(result.width, width);
    assert(result.frameInfo.every((f) => f.key === (f.frame % 2 === 0) && f.type !== "B"), "GOP verification failed");
    assert(result.sizeBytes <= budget, "Video exceeds size budget");
    const bytes = readFileSync(file);
    assert(bytes.indexOf(Buffer.from("moov")) < bytes.indexOf(Buffer.from("mdat")), "Faststart verification failed");
    outputs.push({ path: file, ...result, frameInfo: undefined, crf, budgetBytes: budget, gop: 2, bframes: 0, faststart: true, fullDecodePassed: true });
  }
  const posters = [];
  for (const [frame, file] of [[0, files[2]], [frameCount - 1, files[3]]]) {
    mkdirSync(dirname(file), { recursive: true });
    run(["-i", retained, "-vf", `select=eq(n\\,${frame}),scale=1280:-2,setsar=1`, "-frames:v", "1", file]);
    posters.push({ path: file, sourceFrame: frame, sourceTime: frame / info.fps, width: 1280, height: 720, sizeBytes: statSync(file).size });
  }
  const chapters = [
    { id: "materials", label: "01 Materials", start: 0, end: 1, weight: 1 },
    { id: "mix", label: "02 Mix", start: 1, end: 3, weight: 1 },
    { id: "mould", label: "03 Mould (text-only)", start: 3, end: 4.5, weight: 0.55 },
    { id: "finished", label: "04 Finished block", start: 4.5, end: duration, weight: 1.5 },
  ];
  const totalWeight = chapters.reduce((sum, c) => sum + (c.end - c.start) * c.weight, 0);
  let accumulated = 0;
  for (const chapter of chapters) {
    chapter.scrollStart = accumulated / totalWeight;
    accumulated += (chapter.end - chapter.start) * chapter.weight;
    chapter.scrollEnd = accumulated / totalWeight;
  }
  save(files[4], { source: { path: source, retainedPath: retained, ...info, frameInfo: undefined },
    trim: { lastMotionFrame, lastMotionTime: lastMotionFrame / info.fps, paddingSeconds: 0.3,
      requestedSeconds: trimRequested, duration, frames: frameCount, lastFrameTime: (frameCount - 1) / info.fps },
    chapters, outputs, posters, contactSheet: sheet, inspection: { path: inspection,
      method: "All source frames decoded and measured at 320x180 grayscale. 2 fps and 4 fps sampled contact sheets visually reviewed; not every frame manually viewed." },
    limits: ["No browser/device playback or scroll-seek test; media preparation only.",
      "Boundaries are editorial estimates; slab leaves 3-3.4583s, empty floor 3.4583-4.5s, first block appears at frame 108 (4.5s). No moulding visible."] });
  console.log(JSON.stringify({ outputs, posters, duration }, null, 2));
}
