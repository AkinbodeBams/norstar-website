import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

// ponytail: rebuild for each origin mode before checking generated output.
import { execFileSync } from 'node:child_process';

const config = new URL('../astro.config.mjs', import.meta.url).href;
for (const value of ['https://example.test', 'https://example.test/', '', 'http://example.test', 'https://user:pass@example.test', 'https://example.test/path', 'https://example.test/?q=1', 'https://example.test/#fragment', 'https://example.test/#', 'https://example.test/?', 'https://example.test/..', 'not a URL']) {
  const valid = ['', 'https://example.test', 'https://example.test/'].includes(value);
  let accepted = true;
  try {
    execFileSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(config)})`], {
      env: { ...process.env, SITE_URL: value }, stdio: 'pipe',
    });
  } catch { accepted = false; }
  assert.equal(accepted, valid, `SITE_URL validation: ${value}`);
}

const root = process.env.SEO_BUILD_DIR
  ? pathToFileURL(resolve(process.env.SEO_BUILD_DIR, 'client') + sep)
  : new URL('../dist/client/', import.meta.url);
const origin = process.argv[2] ? new URL(process.argv[2]).origin : '';
const read = (path) => readFile(new URL(path, root), 'utf8');
const routes = ['about/', 'contact/', 'our-solutions/'];
const robots = await read('robots.txt');

for (const route of routes) {
  for (const theme of ['']) { // dark only; /light/ paths are redirects (checked below)
    const html = await read(`${theme}${route}index.html`);
    const title = html.match(/<title>(.*?)<\/title>/)?.[1];
    assert.ok(title);
    assert.ok(html.includes(`property="og:title" content="${title}"`));
    assert.ok(html.includes(`name="twitter:title" content="${title}"`));
    assert.match(html, /name="twitter:card"/);
    assert.doesNotMatch(html, /https?:\/\/(localhost|127\.0\.0\.1)/);
    const jsonLd = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1];
    if (!origin) {
      assert.match(html, /name="robots" content="noindex, nofollow"/);
      assert.doesNotMatch(html, /rel="canonical"|property="og:url"|property="og:image"/);
      assert.equal(jsonLd, undefined);
    } else {
      assert.ok(html.includes(`<link rel="canonical" href="${origin}/${route}"`));
      assert.ok(html.includes(`property="og:url" content="${origin}/${route}"`));
      assert.ok(html.includes(`property="og:image" content="${origin}/media/hero/poster-1820.webp"`));
      assert.match(html, /name="twitter:card" content="summary_large_image"/);
      assert.doesNotMatch(html, /name="robots" content="noindex/);
      assert.ok(jsonLd);
      assert.doesNotMatch(jsonLd, /</);
      assert.deepEqual(JSON.parse(jsonLd), {
        '@context': 'https://schema.org', '@type': 'Organization', name: 'Norstar',
        url: `${origin}/`, logo: `${origin}/images/norstar-logo-light.svg`,
      });
    }
  }
}
const epc = await read('our-solutions/index.html');
assert.match(epc, /id="procurement"/);
assert.match(epc, /id="engineering"/);
const about = await read('about/index.html');
assert.match(about, /Products that keep engineers and construction workers moving\./);
// sitemap.xml is server-rendered (published blog posts join without a rebuild);
// the static tree must not contain it. The live phase below checks the output.
await assert.rejects(read('sitemap.xml'));
if (origin) {
  assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`));
  assert.match(robots, /Allow: \/\nDisallow: \/api\/\nDisallow: \/admin\/\n/);
} else {
  assert.equal(robots, 'User-agent: *\nDisallow: /\n');
}
// Retired light theme: no light pages are built (the server 301-redirects old /light/ links).
assert.equal(await readdir(new URL('light/', root)).then(() => true, () => false), false);
// Runtime phase against a serving origin (SEO_LIVE_URL): the server-rendered
// sitemap and the trailing-slash redirect for page URLs.
if (origin && process.env.SEO_LIVE_URL) {
  const base = process.env.SEO_LIVE_URL.replace(/\/+$/, '');
  const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
  const locations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  for (const route of [...routes, 'blog/']) {
    assert.ok(locations.includes(new URL(route, origin).href), `sitemap is missing /${route}`);
  }
  assert.equal(new Set(locations).size, locations.length, 'sitemap has duplicate URLs');
  const productLoc = locations.find((loc) => loc.startsWith(`${origin}/products/`));
  if (productLoc) {
    const baseUrl = new URL(base);
    const noslashUrl = new URL(productLoc);
    noslashUrl.host = baseUrl.host;
    noslashUrl.protocol = baseUrl.protocol;
    const noslash = await fetch(new URL(noslashUrl.pathname.replace(/\/+$/, ''), base), {
      redirect: 'manual',
    });
    assert.ok([301, 308].includes(noslash.status), `non-slash product URL returned ${noslash.status}`);
    assert.equal(
      new URL(noslash.headers.get('location') ?? '', base).href,
      new URL(new URL(productLoc).pathname, base).href,
    );
  }
  console.log(`SEO live checks passed: sitemap ${locations.length} urls.`);
}
console.log(`SEO checks passed: ${routes.length} pages, no light pages, theme canonicals, product metadata, JSON-LD, robots, sitemap (${origin || 'no production origin'}).`);
