// Serve the small preview film with explicit single-byte-range support. The current
// Assets response ignores Range, so Safari's media probes need an HTTP 206 here.
export async function videoResponse(request: Request, asset: Response): Promise<Response> {
  if (asset.status !== 200) return asset;
  const headers = new Headers(asset.headers);
  headers.set('Content-Type', 'video/mp4');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'public, max-age=3600, no-transform');
  if (request.method === 'HEAD') {
    await asset.body?.cancel();
    return new Response(null, { headers });
  }
  const range = request.headers.get('range');
  const ifRange = request.headers.get('if-range');
  // A stale If-Range validator requires a complete response.
  const matches = !ifRange || ifRange === headers.get('etag') || ifRange === headers.get('last-modified');
  const parts = matches && range?.match(/^bytes=(\d*)-(\d*)$/);
  // Ignore malformed/multipart ranges, as permitted by HTTP, and stream the full file.
  if (!parts || (!parts[1] && !parts[2])) return new Response(asset.body, { headers });
  const bytes = await asset.arrayBuffer();
  const total = bytes.byteLength;
  const suffix = !parts[1];
  const value = Number(suffix ? parts[2] : parts[1]);
  const endValue = parts[2] ? Number(parts[2]) : total - 1;
  const start = suffix ? Math.max(0, total - value) : value;
  const end = suffix ? total - 1 : Math.min(total - 1, endValue);
  if (!Number.isSafeInteger(value) || !Number.isSafeInteger(endValue) ||
      (suffix && value === 0) || start >= total || start > end) {
    headers.set('Content-Range', 'bytes */' + total);
    headers.set('Content-Length', '0');
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + total);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}
