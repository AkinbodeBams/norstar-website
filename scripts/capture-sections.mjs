// Dev aid: screenshots of the page at named sections (or story progress points) for review.
// node scripts/capture-sections.mjs <url> <outDir> [width] [height] [targets...]
// Targets: a section id (#standards) or story:<0-1> for a point in the Meet story.
import { chromium } from 'playwright';
const [url = 'http://127.0.0.1:4326/', out = 'artifacts/verification/sections', w = '1440', h = '900', ...targets] = process.argv.slice(2);
const mobile = Number(w) < 900;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(3500);
for (const t of targets.length ? targets : ['#standards', '#product-range', '#norstar', '#find-us']) {
  if (t.startsWith('story:')) {
    const p = Number(t.slice(6));
    await page.evaluate((p) => { const tr = document.querySelector('.story-track'); const top = tr.getBoundingClientRect().top + scrollY; window.scrollTo(0, top + p * (tr.offsetHeight - innerHeight)); }, p);
    await page.waitForTimeout(2600);
  } else {
    await page.evaluate((id) => { const el = document.querySelector(id); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 80); }, t);
    await page.waitForTimeout(2200);
  }
  await page.screenshot({ path: `${out}/${w}-${t.replace(/[#:.]/g, '_')}.png` });
}
console.log(JSON.stringify({ errors: errors.slice(0, 12) }, null, 1));
await browser.close();
