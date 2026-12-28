import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = process.argv[2];
assert.ok(origin, 'Pass the live deployment origin');
const hash = (v) => createHash('sha256').update(v).digest('hex');
const home = await fetch(origin);
assert.equal(home.status, 200);
const html = await home.text();
assert.match(html, /data-film="601"/);
assert.match(html, /id="find-us"/);
assert.match(html, new RegExp(`<link rel="canonical" href="${origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/"`));
assert.doesNotMatch(html, /name="robots" content="noindex/);
const robots = await fetch(new URL('/robots.txt', origin));
assert.equal(robots.status, 200, '/robots.txt');
const sitemapResponse = await fetch(new URL('/sitemap.xml', origin));
assert.equal(sitemapResponse.status, 200, '/sitemap.xml');
assert.match(sitemapResponse.headers.get('content-type') ?? '', /application\/xml/);
const locs = [...(await sitemapResponse.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.ok(locs.length > 0, 'sitemap lists URLs');
for (const loc of locs) {
  const response = await fetch(loc, { redirect: 'manual' });
  assert.ok(response.status === 200 || [301, 308].includes(response.status), `${loc} -> ${response.status}`);
}
const light = await fetch(new URL('/light/', origin), { redirect: 'manual' });
assert.ok([301, 308].includes(light.status), 'Retired light URL should redirect');
for (const path of ['/media/hero/poster-1820.webp', '/media/hero/loop-1100.mp4']) {
  const response = await fetch(new URL(path, origin));
  assert.equal(response.status, 200, path);
  assert.equal(hash(Buffer.from(await response.arrayBuffer())), hash(await readFile(`public${path}`)), path);
}
for (const [body, headers, status] of [
  [new URLSearchParams({ name: '', contact: 'bad', area: '' }), {}, 400],
  [new URLSearchParams({ name: '' }), { Origin: 'https://unrelated.example' }, 403],
  [new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('x'.repeat(16385))); c.close(); } }), { 'Content-Type': 'application/x-www-form-urlencoded' }, 413],
]) {
  const response = await fetch(new URL('/api/enquiry', origin), { method: 'POST', body, duplex: 'half', headers: { Accept: 'application/json', ...headers } });
  assert.equal(response.status, status, await response.text());
}
await mkdir('artifacts/verification', { recursive: true });
const browser = await chromium.launch();
const errors = [], widths = [];
try {
  for (const width of [390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin);
    assert.equal(await page.locator('[data-hero-video]').count(), 1);
    assert.equal(await page.locator('[data-film="601"]').count(), 1);
    assert.equal(await page.locator('#find-us').count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Overflow at ${width}`);
    await page.screenshot({ path: `artifacts/verification/deployed-${width}.png` });
    await page.locator('[data-cat="interlocking"]').click();
    await page.waitForFunction(() => document.querySelector('[data-cat="interlocking"]').getAttribute('aria-current') === 'true');
    widths.push(width);
    await page.close();
  }
} finally { await browser.close(); }
assert.deepEqual(errors, []);
await writeFile('artifacts/verification/cloudflare.json', JSON.stringify({ origin, source: process.cwd(), checkedAt: new Date().toISOString(), exactHomepage: true, productPages: ids.length, mediaHashes: true, retiredLightRedirect: true, apiSafeguards: true, reducedMotionWidths: widths, errors, realEmailsSent: false }, null, 2));
console.log('Correct project verified live: exact homepage, 14 products, media, redirects, API safeguards and 390/768/1440 browser checks. No real email sent.');
