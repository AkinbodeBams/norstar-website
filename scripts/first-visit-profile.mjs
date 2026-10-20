// First visit, scrolling steadily from the top: a CPU profile across the first seconds, and for
// every long task the code it spent its time in (self time, with the nearest caller in our own
// modules), so each freeze has a name.
// node scripts/first-visit-profile.mjs [base] [seconds]
import { chromium } from "playwright";
const [base = "http://127.0.0.1:4324", secs = "14"] = process.argv.slice(2);
const browser = await chromium.launch({ headless: false, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true }); });
const cdp = await page.context().newCDPSession(page);
await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
await page.goto(base + "/", { waitUntil: "load" });
await cdp.send("Profiler.start");
const origin = await page.evaluate(() => performance.timeOrigin);
await page.waitForTimeout(1200);
await page.mouse.move(720, 450);
const end = Date.now() + +secs * 1000;
while (Date.now() < end) { await page.mouse.wheel(0, 70); await page.waitForTimeout(80); }
const { profile } = await cdp.send("Profiler.stop");
const lt = await page.evaluate(() => window.__lt);
const marks = await page.evaluate(() => performance.getEntriesByType("mark").map((m) => [m.name, Math.round(m.startTime)]));
const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
// Profile timestamps are monotonic µs; map to performance.now() via the first sample's offset.
let t = profile.startTime; const seq = [];
profile.samples.forEach((id, i) => { t += profile.timeDeltas[i]; seq.push([t, id]); });
// Calibrate: profile startTime (µs, monotonic) vs performance.timeOrigin (ms, epoch) is not directly comparable;
// use the CDP clock: Runtime.evaluate performance.now() is close to (t - start)/1000 + profiler start's perf time.
const label = (id) => { const n = nodes.get(id), f = n.callFrame; return `${f.functionName || "(anon)"} ${f.url.split("/").pop().split("?")[0]}:${f.lineNumber}`; };
const ours = (id) => { for (let x = id; x; x = parent.get(x)) { const u = nodes.get(x).callFrame.url; if (/\/_astro\/|\/src\//.test(u) && !/three\.module|vendor/.test(u)) return label(x); } return "(no own frame)"; };
// Find the profiler-clock offset by matching the busiest stretch to the first long task (good enough
// to attribute tasks that are hundreds of ms long): offset = perfNow - profileMs.
const perfAtStop = await page.evaluate(() => performance.now());
const profEnd = seq[seq.length - 1][0] / 1000;
const off = perfAtStop - profEnd;
console.log("marks", marks.filter(([n]) => /story|stage|atmo|estate/.test(n)).map((m) => m.join("@")).join("  "));
for (const [s, d] of lt.filter(([, d]) => d > 150)) {
  const inTask = seq.filter(([tt]) => tt / 1000 + off >= s && tt / 1000 + off <= s + d);
  const self = {}, mine = {};
  for (const [, id] of inTask) { const n = nodes.get(id); if (/idle|\(program\)/.test(n.callFrame.functionName)) continue; self[label(id)] = (self[label(id)] ?? 0) + 1; mine[ours(id)] = (mine[ours(id)] ?? 0) + 1; }
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ×${v}`).join(" | ");
  console.log(`\nTASK at ${Math.round(s)} ms, ${Math.round(d)} ms\n  self: ${top(self)}\n  ours: ${top(mine)}`);
}
await browser.close();
