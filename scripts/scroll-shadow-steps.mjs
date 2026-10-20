// Records the live story during a slow real-wheel scroll (governor active): one JPEG per drawn
// frame plus per-frame state (progress, near plane, shadow box size, casters, tier steps), and
// reports how often the shadow box changed. node scripts/scroll-shadow-steps.mjs <base> [from] [to] [tag]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const [base, from = "0.55", to = "0.8", tag = "run"] = process.argv.slice(2);
const out = `artifacts/verification/flicker/rec-${tag}`;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: false, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(base + "/?debug", { waitUntil: "load" });
await p.mouse.move(700, 450);
await p.mouse.wheel(0, 400);
await p.waitForFunction(() => document.querySelector("[data-story]")?.dataset.live === "true" && window.__story, null, { timeout: 180000 });
await p.waitForTimeout(12000);
const go = (f) => p.evaluate((f) => { const t = document.querySelector(".story-track"); scrollTo(0, scrollY + t.getBoundingClientRect().top + f * (t.offsetHeight - innerHeight)); }, f);
await go(+from);
await p.waitForTimeout(4000);
await p.evaluate(() => {
  const r = window.__story.renderer, render = r.render.bind(r), cv = r.domElement;
  window.__frames = []; window.__rec = true;
  r.render = (s, c) => {
    render(s, c);
    if (!window.__rec || !c.isPerspectiveCamera || c.far < 10000) return;
    let key, cast = 0;
    s.traverse((o) => { if (o.isDirectionalLight && o.castShadow !== undefined && o.shadow && !key && o.intensity > 1) key = o; if (o.isMesh && o.castShadow) cast++; });
    window.__frames.push({ t: performance.now(), p: window.__story.state().cur, near: c.near, span: key?.shadow.camera.right, kx: key?.position.x, cast, steps: document.documentElement.dataset.tierSteps ?? "", img: window.__frames.length % 1 === 0 ? cv.toDataURL("image/jpeg", 0.8) : "" });
  };
});
// Slow, steady wheel: like a visitor reading.
const track = await p.evaluate(() => document.querySelector(".story-track").offsetHeight - innerHeight);
const px = (+to - +from) * track, steps = Math.round(px / 40);
for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, 40); await p.waitForTimeout(45); if (i % 40 === 0) await p.evaluate(() => { if (window.__frames.length > 900) window.__rec = false; }); }
await p.waitForTimeout(1500);
const frames = await p.evaluate(() => { window.__rec = false; return window.__frames; });
frames.forEach((f, i) => { if (f.img) writeFileSync(`${out}/f${String(i).padStart(4, "0")}.jpg`, Buffer.from(f.img.split(",")[1], "base64")); delete f.img; });
writeFileSync(`${out}/frames.json`, JSON.stringify(frames, null, 1));
const spans = frames.filter((f, i) => i && f.span !== frames[i - 1].span).length, casts = frames.filter((f, i) => i && f.cast !== frames[i - 1].cast).map((f) => [f.p.toFixed(3), f.cast]);
console.log({ frames: frames.length, spanChanges: spans, casterChanges: casts, steps: frames.at(-1)?.steps, pRange: [frames[0]?.p, frames.at(-1)?.p] });
await b.close();
