import type { APIRoute } from 'astro';
import { products, isLive } from '../data/products';
import { getDatabase } from '../server/db/client';
import { listPublished } from '../server/services/blogService';

// Server-rendered so published blog posts join the static routes without a rebuild.
export const prerender = false;

export const GET: APIRoute = async ({ site, locals }) => {
  const base = site;
  const urls: string[] = [];
  if (base) {
    urls.push('/', '/our-solutions/', '/about/', '/contact/', '/blog/',
      ...products.filter((product) => isLive(product)).map(({ id }) => `/products/${id}/`));
    try {
      // First page of published posts; the blog index paginates the rest.
      const { items } = await listPublished(await getDatabase(locals), { q: '', category: '', page: 1 });
      urls.push(...items.map(({ slug }) => `/blog/${slug}/`));
    } catch {
      // Database outage: ship the static routes rather than a broken sitemap.
    }
  }
  const body = urls
    .map((path) => `  <url><loc>${new URL(path, base).href.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</loc></url>`)
    .join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body ? `\n${body}\n` : ''}</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=1800' } },
  );
};
