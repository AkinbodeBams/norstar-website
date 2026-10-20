// Procedural concrete textures (same recipes as the owner's catalogue). Runs in a
// worker via OffscreenCanvas so painting never blocks scrolling or video playback.
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
type Make = (n: number) => [OffscreenCanvas | HTMLCanvasElement, Ctx];
export const TEXTURE_KEYS = ["concrete", "concreteBump", "stone", "paver", "split", "rough"] as const;
export type TextureKey = (typeof TEXTURE_KEYS)[number];
export const TEXTURE_SPEC: Record<TextureKey, { repeat: number; srgb: boolean }> = {
  concrete: { repeat: 0.6, srgb: true }, concreteBump: { repeat: 0.6, srgb: false },
  stone: { repeat: 0.5, srgb: true }, paver: { repeat: 0.6, srgb: true }, split: { repeat: 0.4, srgb: true },
  rough: { repeat: 0.7, srgb: false },
};

type Out = Record<TextureKey, OffscreenCanvas | HTMLCanvasElement>;
const BATCH = 600;

/** Paints every texture in one go (main-thread fallback). */
export function paintTextures(make: Make): Out {
  const steps = paintSteps(make);
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}

/** Same recipes, pausing every few hundred shapes so a worker can let the GPU catch up between batches. */
export function* paintSteps(make: Make): Generator<void, Out> {
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; // deterministic
  const concrete = function* (bump: boolean) {
    const N = 512, [c, g] = make(N);
    g.fillStyle = bump ? "#808080" : "#bdbdb9";
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < 26000; i++) {
      if (i % BATCH === 0) yield;
      const v = bump ? 60 + rand() * 170 : 165 + rand() * 75;
      const warm = bump ? 0 : (rand() - 0.5) * 10;
      g.fillStyle = `rgb(${v + warm},${v},${v - warm})`;
      g.beginPath();
      g.ellipse(rand() * N, rand() * N, 1 + rand() * 3.5, 1 + rand() * 3.5, rand() * 3, 0, 6.283);
      g.fill();
    }
    for (let i = 0; i < 220; i++) { // small air pits
      g.fillStyle = bump ? "rgb(20,20,20)" : "rgba(95,95,92,0.8)";
      g.beginPath();
      g.arc(rand() * N, rand() * N, 0.8 + rand() * 1.6, 0, 6.283);
      g.fill();
    }
    return c;
  };
  const grain = function* (base: string, count: number, lo: number, span: number, alpha: number) {
    const [c, g] = make(256);
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < count; i++) {
      if (i % BATCH === 0) yield;
      const v = lo + rand() * span;
      g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
      g.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2);
    }
    return c;
  };
  const splitFace = function* () {
    const N = 512, [c, g] = make(N);
    g.fillStyle = "#808080";
    g.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) { // soft blotches = uneven rock face
      const x = rand() * N, y = rand() * N, r0 = 15 + rand() * 55, v = 40 + rand() * 180;
      const gr = g.createRadialGradient(x, y, 0, x, y, r0);
      gr.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
      gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = gr;
      g.fillRect(x - r0, y - r0, r0 * 2, r0 * 2);
    }
    for (let i = 0; i < 16000; i++) {
      if (i % BATCH === 0) yield;
      const v = 70 + rand() * 120;
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      g.fillRect(rand() * N, rand() * N, 1 + rand() * 2, 1 + rand() * 2);
    }
    return c;
  };
  // Evaluated in this order so the shared random sequence (and every pixel) stays the same.
  const concreteTex = yield* concrete(false), concreteBump = yield* concrete(true);
  const stone = yield* grain("#808080", 9000, 90, 90, 0.55), paver = yield* grain("#a4a4a4", 7000, 135, 55, 0.5);
  const split = yield* splitFace();
  // Roughness (continuous-3d): values 0.8–1.0 so concrete stays matte, with faint smoother
  // patches. Painted last so the textures above keep their exact pixels.
  const rough = yield* grain("#ececec", 6000, 196, 59, 0.55);
  return { concrete: concreteTex, concreteBump, stone, paver, split, rough };
}
