import { paintSteps, TEXTURE_KEYS } from "./texture-recipes";
self.onmessage = async () => {
  // The canvases rasterise on the GPU process, which also draws the page. One unbroken paint
  // (~70k shapes) kept it busy for ~1 s: page frames froze and the main thread's WebGL start-up
  // queued behind it. Paint in small batches instead; after each, a one-pixel read-back waits
  // for the GPU to finish it and a short pause lets page frames through. Same calls in the
  // same order, so the same pixels; only the timing changes.
  let current: OffscreenCanvasRenderingContext2D | undefined;
  const steps = paintSteps((n) => { const c = new OffscreenCanvas(n, n); current = c.getContext("2d")!; return [c, current]; });
  let r = steps.next();
  while (!r.done) {
    current?.getImageData(0, 0, 1, 1);
    await new Promise((ok) => setTimeout(ok, 4));
    r = steps.next();
  }
  const out = r.value;
  for (const k of TEXTURE_KEYS) (out[k] as OffscreenCanvas).getContext("2d")!.getImageData(0, 0, 1, 1);
  const bitmaps = TEXTURE_KEYS.map((k) => (out[k] as OffscreenCanvas).transferToImageBitmap());
  (self as unknown as Worker).postMessage(bitmaps, bitmaps);
};
