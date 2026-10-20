// Builds artifacts/previews/continuous-3d.html: every Meet story beat on the high tier beside
// the static fallback, plus the two hero options, the hand-off, phone frames and the measured
// numbers. Images are re-encoded as small JPEGs and embedded, so the page is one file.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import ffmpeg from "@ffmpeg-installer/ffmpeg";

const F = "artifacts/verification/continuous/final", D = "artifacts/verification/continuous/dev";
const img = (path, w = 960) => {
  if (!existsSync(path)) return "";
  const jpg = execFileSync(ffmpeg.path, ["-loglevel", "error", "-i", path, "-vf", `scale=${w}:-2`, "-q:v", "5", "-f", "image2", "-c:v", "mjpeg", "-"], { maxBuffer: 32e6 });
  return `data:image/jpeg;base64,${jpg.toString("base64")}`;
};
const beats = [
  ["0000", "0.00", "Meet copy over the hanging blocks"],
  ["0.10", "0.10", "Camera drifts in through the blocks"],
  ["0.30", "0.30", "Walls rise; the orbit begins"],
  ["0.45", "0.45", "Eye level after a ~42° orbit; pavers fill the compound"],
  ["0.60", "0.60", "Boundary wall and apron finish the plot"],
  ["0.79", "0.79", "Aerial: the house and its interlocking road"],
  ["0.88", "0.88", "The street; one block starts to lift off the roof"],
  ["1000", "1.00", "Hand-off: one hollow block, framed as Standards opens"],
];
const fig = (src, cap, cls = "") => src ? `<figure class="${cls}"><img src="${src}" alt="${cap}" loading="lazy"><figcaption>${cap}</figcaption></figure>` : "";
const rows = beats.map(([f, p, cap]) => `<div class="beat"><p class="p">p ${p}</p><p class="cap">${cap}</p>${fig(img(`${F}/1440-high-story-${f}.png`), "High tier (live 3D)")}${fig(img(`${F}/1440-static-story-${f}.png`), "Static fallback (pre-rendered stills)")}</div>`).join("\n");
const lh = existsSync("artifacts/verification/continuous/lighthouse/summary.json") ? JSON.parse(readFileSync("artifacts/verification/continuous/lighthouse/summary.json", "utf8")) : [];
const lhRows = ["branch 3", "continuous"].flatMap((b) => ["mobile", "desktop"].map((pr) => {
  const r = lh.filter((x) => x.build === b && x.preset === pr);
  if (!r.length) return "";
  const avg = (k) => r.reduce((a, x) => a + x[k], 0) / r.length;
  return `<tr><td>${b}</td><td>${pr}</td><td>${r.map((x) => x.score).join(" / ")}</td><td>${(avg("lcp") / 1000).toFixed(1)} s</td><td>${Math.round(avg("tbt"))} ms</td><td>${avg("cls").toFixed(2)}</td></tr>`;
})).join("");
const fps = (n) => { try { return JSON.parse(readFileSync(`artifacts/verification/continuous/fps-${n}.json`, "utf8")); } catch { return null; } };
const a = fps("1440-auto");

const html = `<title>Norstar Continuous 3D</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700&family=Inter:wght@400;500&family=IBM+Plex+Mono&display=swap">
<style>
/* Layout: a review sheet in the site's own navy; each story beat is one row, live 3D beside its fallback. */
:root { --bg: #03173a; --panel: #0b2448; --fg: #ffffff; --muted: #a9b9cb; --line: rgba(255,255,255,.14); --gold: #f4cd75;
  --display: Manrope, "Segoe UI", system-ui, sans-serif; --body: Inter, system-ui, sans-serif; --mono: "IBM Plex Mono", ui-monospace, monospace; color-scheme: dark; }
body { background: var(--bg); color: var(--fg); font: 15px/1.6 var(--body); }
main { max-width: 1240px; margin: 0 auto; padding-block: 48px 80px; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); display: grid; gap: 56px; }
h1, h2 { font-family: var(--display); font-weight: 700; letter-spacing: -.02em; text-wrap: balance; margin: 0; }
h1 { font-size: clamp(32px, 5vw, 56px); line-height: 1.02; }
h2 { font-size: clamp(22px, 2.6vw, 30px); }
p { margin: 0; max-width: 68ch; }
.lede { color: var(--muted); font-size: 17px; }
a { color: var(--gold); }
section { display: grid; gap: 20px; }
.beat { display: grid; grid-template-columns: 110px 1fr 1fr; gap: 16px 20px; align-items: start; padding-block: 20px; border-top: 1px solid var(--line); }
.beat .p { font: 13px var(--mono); color: var(--gold); grid-row: span 2; padding-top: 2px; }
.beat .cap { grid-column: 2 / -1; font-family: var(--display); font-weight: 500; font-size: 17px; }
figure { margin: 0; display: grid; gap: 6px; min-width: 0; }
figure img { width: 100%; height: auto; border-radius: 3px; display: block; }
figcaption { font: 12px var(--mono); color: var(--muted); letter-spacing: .02em; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.phones { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid var(--line); white-space: nowrap; }
th { font: 12px var(--mono); color: var(--muted); text-transform: uppercase; letter-spacing: .06em; }
.scroll { overflow-x: auto; }
ul { margin: 0; padding-left: 1.2em; display: grid; gap: 6px; max-width: 75ch; }
.k { font-family: var(--mono); font-size: 13px; color: var(--gold); }
@media (max-width: 720px) { .beat { grid-template-columns: 1fr; } .beat .p { grid-row: auto; } .beat .cap { grid-column: auto; } .pair { grid-template-columns: 1fr; } .phones { grid-template-columns: 1fr 1fr; } }
</style>
<main>
<header style="display:grid;gap:14px">
  <p class="k">feat/continuous-3d · 20 October 2026</p>
  <h1>Meet BlockForge, continuous edition</h1>
  <p class="lede">One background, one particle field from hero to footer, a 9.5-screen story with a travelling camera, and concrete that reads as concrete. Live preview: <a href="https://norstar-continuous-3d.galaxysailor.workers.dev">norstar-continuous-3d.galaxysailor.workers.dev</a> (add <span class="k">?hero=3d</span> for the 3D hero, <span class="k">?tier=high|medium|low|static</span> to force a tier).</p>
</header>

<section>
  <h2>Story beats: high tier and static fallback</h2>
  <p class="lede">Captured at 1440 × 900 on an Intel UHD 620 (ANGLE/D3D11), tier forced so both columns show the same scroll positions. The fallback stills are rendered from the high tier on a transparent background, so the page colour behind them is the page's own.</p>
  <div>${rows}</div>
</section>

<section>
  <h2>Hero: film or live 3D</h2>
  <p class="lede">Left: the existing hero film, now under the particle field, dissolving its own lower edge onto the atmosphere. Right: <span class="k">?hero=3d</span>. Once loaded, the story's hanging blocks stand in the hero, and the camera drifts toward them as you scroll. The 3D hero shows only particles and the headline for its first few seconds while three.js loads, and it costs first-load work the film does not, so the film stays the default.</p>
  <div class="pair">${fig(img(`${F}/1440-high-hero.png`), "Default: film under particles")}${fig(img(`${F}/1440-high-hero3d-story-0000.png`), "?hero=3d: live blocks (shown at the story start)")}</div>
</section>

<section>
  <h2>Hand-off into Standards</h2>
  <p class="lede">The story ends on Standards' first block with the same camera distance, view offset, tilt and turn. When Standards takes the screen nothing jumps, and the copy scrolls over a block that stays put.</p>
  <div class="pair">${fig(img(`${F}/1440-high-story-1000.png`), "Story, p 1.00")}${fig(img(`${F}/1440-high-gap-50.png`), "Halfway through the gap: copy moves, block holds")}</div>
</section>

<section>
  <h2>Phone (390 × 844, medium, emulated)</h2>
  <div class="phones">${["story-0000", "story-0.38", "story-0.79", "story-1000"].map((n) => fig(img(`${D}/390-medium-${n}.png`, 390), n.replace("story-", "p "))).join("")}</div>
</section>

<section>
  <h2>Measured</h2>
  <ul>
    <li>Tier chosen on this laptop (Intel UHD 620, detect-gpu benchmark tier 2): <b>medium</b>. Scrolling the hero, the whole story and Standards in a headed browser: <b>${a ? `${a.fps} fps average, p95 ${a.p95Ms} ms` : "see fps json"}</b>. The same pass on the live branch-3 preview: 39.3 fps, p95 50 ms, p99 184 ms.</li>
    <li>Background at every section boundary: within 2/255 above vs below, within 1/255 of #03173a. The same gutter points before, at the start, middle and end of the story, in the gap and in Standards: 0/255 shift.</li>
    <li>Atmosphere mean colour: CSS twin (3.3, 23.7, 59.7), Shaders (WebGPU) ≈ (5, 24, 61), token (3, 23, 58).</li>
    <li>Not tested: a physical phone, Safari or a high-end desktop GPU. "High" was forced for these captures and runs slower than 60 fps on this laptop.</li>
  </ul>
  <div class="scroll"><table><thead><tr><th>Build</th><th>Lighthouse</th><th>Scores</th><th>LCP</th><th>TBT</th><th>CLS</th></tr></thead><tbody>${lhRows}</tbody></table></div>
</section>
</main>`;
mkdirSync("artifacts/previews", { recursive: true });
writeFileSync("artifacts/previews/continuous-3d.html", html);
console.log((html.length / 1e6).toFixed(2), "MB");
