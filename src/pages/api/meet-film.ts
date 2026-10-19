import type { APIRoute } from 'astro';
import { videoResponse } from '../../lib/video-response';
export const prerender = false;

export const GET: APIRoute = async ({ request }) => {
  const { env } = await import('cloudflare:workers');
  // Fetch only the fixed, approved local asset; never proxy visitor-supplied URLs.
  const assets = env.ASSETS;
  const source = new URL('/media/meet/mobile-inline.mp4', request.url);
  const asset = await assets.fetch(new Request(source, { method: request.method === 'HEAD' ? 'HEAD' : 'GET' }));
  return videoResponse(request, asset);
};
export const HEAD = GET;
