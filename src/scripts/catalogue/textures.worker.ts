import { paintTextures, TEXTURE_KEYS } from "./texture-recipes";
self.onmessage = () => {
  const out = paintTextures((n) => { const c = new OffscreenCanvas(n, n); return [c, c.getContext("2d")!]; });
  const bitmaps = TEXTURE_KEYS.map((k) => (out[k] as OffscreenCanvas).transferToImageBitmap());
  (self as unknown as Worker).postMessage(bitmaps, bitmaps);
};
