// Long tasks while scrolling into the Meet story for the first time, against the story's setup marks.
// node scripts/startup-probe.mjs [base] [cpuSlowdown]
import { chromium } from "playwright";
const [base = "http://127.0.0.1:4326", cpu = "1"] = process.argv.slice(2);
const browser = await chromium.launch({ headless: false, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const cdp = await page.context().newCDPSession(page);
if (+cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: +cpu });
await page.addInitScript(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true }); });
await page.goto(base + "/", { waitUntil: "load" });
await page.waitForTimeout(2500);
const [top, len] = await page.evaluate(() => { const t = document.querySelector(".story-track"); return [t.getBoundingClientRect().top + scrollY, t.offsetHeight - innerHeight]; });
await page.mouse.move(720, 450);
const t0 = await page.evaluate(() => performance.now());
// A reader: bursts of scrolling with short pauses. Wheel times are kept to tell felt hangs
// (a long task while scrolling) from work done in a pause.
const wheels = [];
let n = 0;
while ((await page.evaluate(() => scrollY)) < top + len * 0.35) {
  wheels.push(await page.evaluate(() => performance.now()));
  await page.mouse.wheel(0, 80); await page.waitForTimeout(100);
  if (+(process.env.PAUSE ?? 1200) && ++n % 8 === 0) await page.waitForTimeout(+(process.env.PAUSE ?? 1200));
}
await page.waitForTimeout(1500);
const r = await page.evaluate(() => ({ lt: window.__lt, marks: performance.getEntriesByType("mark").filter((m) => /story|stage|standards|atmosphere/.test(m.name)).map((m) => [m.name, Math.round(m.startTime)]) }));
console.log("scroll started at", Math.round(t0));
console.log("marks", JSON.stringify(r.marks));
console.log("long tasks (start, ms) after scroll start:", JSON.stringify(r.lt.filter(([s, d]) => s > t0 - 50 && d > 80)));
const felt = r.lt.filter(([st, d]) => st > t0 - 50 && wheels.some((w) => w < st + d && w > st - 150));
console.log("felt while scrolling (start, ms):", JSON.stringify(felt), "blocked", felt.reduce((a, [, d]) => a + Math.max(0, d - 50), 0));
console.log("worst task ms:", Math.max(0, ...r.lt.filter(([s]) => s > t0 - 50).map(([, d]) => d)), "total blocked ms:", r.lt.filter(([s]) => s > t0 - 50).reduce((a, [, d]) => a + Math.max(0, d - 50), 0));
await browser.close();
