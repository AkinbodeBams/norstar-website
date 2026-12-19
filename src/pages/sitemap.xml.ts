import type { APIRoute } from 'astro';
import { products, isLive } from '../data/products';

export const prerender = true;
export const GET: APIRoute = ({ site }) => {
  const routes = site ? [
    '/', '/our-solutions/', '/about/', '/contact/',
    ...products.filter((product) => isLive(product)).map(({ id }) => `/products/${id}/`),
  ].map((path) => new URL(path, site).href) : [];
  const urls = routes.map((url) => `  <url><loc>${url.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</loc></url>`).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls ? `\n${urls}\n` : ''}</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
