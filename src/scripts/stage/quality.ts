// Adaptive quality for the shared 3D stage. A tier is picked once at load (detect-gpu gives
// the first guess from the GPU name; benchmarks are self-hosted under /gpu-benchmarks), then
// the frame rate is watched while the stage is drawing: if it stays under ~50 fps the
// governor drops one feature at a time, in this order:
//   post-processing → atmosphere animation → AO → shadow softness → shadow map size → particle count → pixel ratio.
// It never switches shadows off: that changes every shader program, and recompiling them all
// mid-scroll froze the page for seconds on integrated GPUs. Softer and smaller maps cost nothing to apply.
// `?tier=high|medium|low|static` overrides the guess (captures and device testing).
// Heavy 3D work also waits for `engaged()`: the visitor's first scroll, touch, key or pointer
// press (the stills cover the story until the live view is ready).
export type TierName = "high" | "medium" | "low" | "static";

export interface Quality {
  tier: TierName;
  /** Bloom on highlights (high only). */
  post: boolean;
  /** Screen-space AO where blocks meet (high only). */
  ao: boolean;
  /** "animated" (high), "slow" (medium: renders on scroll changes, then holds), "css" (low/static/no WebGPU). */
  atmosphere: "animated" | "slow" | "css";
  /** "soft" (2048 map, wide filter), "basic" (1024), "baked" (contact blobs only). */
  shadows: "soft" | "basic" | "baked";
  /** Shadow map size override (the governor halves it under load; the light's programs stay the same). */
  shadowSize?: number;
  /** Multiplier on particle counts. */
  particles: number;
  maxDpr: number;
  /** MeshPhysicalMaterial concrete with roughness maps; false = simple standard material. */
  physical: boolean;
  /** Rounded block edges (bevelled extrusions). */
  bevel: boolean;
  /** Multisampled edges on the shared stage (fixed when the canvas is created). */
  aa: boolean;
}

const TIERS: Record<TierName, Quality> = {
  high: { tier: "high", post: true, ao: true, atmosphere: "animated", shadows: "soft", particles: 1, maxDpr: 2, physical: true, bevel: true, aa: true },
  medium: { tier: "medium", post: false, ao: false, atmosphere: "slow", shadows: "basic", particles: 0.6, maxDpr: 1.5, physical: true, bevel: true, aa: true },
  low: { tier: "low", post: false, ao: false, atmosphere: "css", shadows: "baked", particles: 0.3, maxDpr: 1, physical: false, bevel: false, aa: true },
  static: { tier: "static", post: false, ao: false, atmosphere: "css", shadows: "baked", particles: 0, maxDpr: 1, physical: false, bevel: false, aa: false },
};

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const forced = () => {
  const t = new URLSearchParams(location.search).get("tier");
  return t && t in TIERS ? (t as TierName) : undefined;
};

function webglOK() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch { return false; }
}

/** First guess: forced → reduced motion/no WebGL → detect-gpu → conservative default. */
async function guess(): Promise<{ tier: TierName; gpu?: string; why: string }> {
  const f = forced();
  if (f) return { tier: f, why: "forced by ?tier" };
  if (reduced()) return { tier: "static", why: "prefers-reduced-motion" };
  if (typeof WebGLRenderingContext === "undefined") return { tier: "static", why: "no WebGL" };
  const coarse = matchMedia("(pointer: coarse)").matches;
  try {
    const { getGPUTier } = await import("detect-gpu");
    const r = await getGPUTier({ benchmarksURL: "/gpu-benchmarks" });
    if (r.type === "WEBGL_UNSUPPORTED") return { tier: "static", gpu: r.gpu, why: r.type };
    // BLOCKLISTED/FALLBACK: unknown or software GPUs. Low still runs the camera path cheaply.
    let tier: TierName = r.tier >= 3 ? "high" : r.tier === 2 ? "medium" : r.tier === 1 ? "low" : "static";
    if (r.type === "FALLBACK" || r.type === "BLOCKLISTED") tier = coarse ? "low" : "medium";
    if (/swiftshader|llvmpipe|software/i.test(r.gpu ?? "")) tier = "static";
    // Phones never start on high: thermal limits arrive after a minute of scrolling.
    if ((r.isMobile || coarse) && tier === "high") tier = "medium";
    return { tier, gpu: r.gpu, why: `${r.type} tier ${r.tier}${r.fps ? ` (~${r.fps} fps)` : ""}` };
  } catch {
    // detect-gpu failed: confirm WebGL exists at all before guessing a tier.
    if (!webglOK()) return { tier: "static", why: "no WebGL" };
    return { tier: coarse ? "low" : "medium", why: "detect-gpu unavailable" };
  }
}

type Listener = (q: Quality, step: string) => void;
let current: Quality | undefined;
let pending: Promise<Quality> | undefined;
const listeners: Listener[] = [];

export function getQuality(): Promise<Quality> {
  return (pending ??= guess().then(({ tier, gpu, why }) => {
    current = { ...TIERS[tier] };
    // Test switches: ?noao, ?nopost (bisecting the high tier's post-processing).
    const sp = new URLSearchParams(location.search);
    if (sp.has("noao")) current.ao = false;
    if (sp.has("nopost")) current.post = false;
    if (sp.has("nophys")) current.physical = false;
    if (sp.has("noshadow")) current.shadows = "baked";
    if (sp.has("noaa")) current.aa = false;
    const root = document.documentElement;
    root.dataset.tier = tier;
    root.dataset.tierWhy = why;
    if (gpu) root.dataset.gpu = gpu;
    return current;
  }));
}
export const quality = () => current;
export function onQualityChange(fn: Listener) { listeners.push(fn); }

// ---------- Governor: step down one feature at a time when frames run long ----------
const LADDER: [string, (q: Quality) => boolean][] = [
  ["post", (q) => q.post && !(q.post = false)],
  ["atmosphere", (q) => q.atmosphere === "animated" ? ((q.atmosphere = "slow"), true) : q.atmosphere === "slow" ? ((q.atmosphere = "css"), true) : false],
  ["ao", (q) => q.ao && !(q.ao = false)],
  ["shadows", (q) => q.shadows === "soft" ? ((q.shadows = "basic"), true) : false],
  ["shadow map", (q) => q.shadows !== "baked" && (q.shadowSize ?? 1024) > 512 ? ((q.shadowSize = 512), true) : false],
  ["particles", (q) => q.particles > 0.3 ? ((q.particles = Math.max(0.3, q.particles * 0.5)), true) : false],
  ["pixel ratio", (q) => q.maxDpr > 1 ? ((q.maxDpr = Math.max(1, q.maxDpr - 0.5)), true) : false],
];
function tierOf(q: Quality): TierName {
  if (q.post || q.ao) return "high";
  if (q.shadows !== "baked") return "medium";
  return "low";
}
let frames = 0, time = 0, slowWindows = 0, armedAt = 0;
/** Call once per drawn frame with its delta (s). Ignores the first seconds (shader warm-up). */
export function sampleFrame(dt: number) {
  const q = current;
  if (!q || q.tier === "static" || forced()) return;
  const now = performance.now();
  if (!armedAt) armedAt = now + 3500;
  if (now < armedAt || dt <= 0 || dt > 0.25) return;
  frames++; time += dt;
  if (time < 1.5) return;
  const fps = frames / time;
  frames = 0; time = 0;
  slowWindows = fps < 50 ? slowWindows + 1 : 0;
  if (slowWindows < 2) return;
  slowWindows = 0;
  armedAt = now + 2500; // let the change settle before judging again
  for (const [name, step] of LADDER) if (step(q)) {
    q.tier = tierOf(q);
    document.documentElement.dataset.tier = q.tier;
    const log = (document.documentElement.dataset.tierSteps ?? "").split(",").filter(Boolean);
    document.documentElement.dataset.tierSteps = [...log, name].join(",");
    listeners.forEach((fn) => fn(q, name));
    return;
  }
}

/** Resolves once scrolling has paused for `gap` ms (or after `max` ms at most). Heavy one-off
 *  setup waits for it: smooth scrolling runs on the main thread, so a long task while the
 *  visitor scrolls is felt as a hang; during a pause it is not. The stills cover the wait.
 *  The waits share one budget: once a wait runs out (the visitor keeps scrolling), the next
 *  ones pass straight through for a while, so a whole setup is delayed by `max` at most. */
let hurryUntil = 0;
export function quiet(gap = 200, max = 3000) {
  if (performance.now() < hurryUntil) return Promise.resolve();
  return new Promise<void>((done) => {
    const evs = ["scroll", "wheel", "touchmove", "keydown"] as const;
    let timer = 0;
    const finish = (timedOut: boolean) => {
      clearTimeout(timer); clearTimeout(cap); evs.forEach((e) => removeEventListener(e, poke));
      if (timedOut) hurryUntil = performance.now() + 10000;
      done();
    };
    const poke = () => { clearTimeout(timer); timer = window.setTimeout(() => finish(false), gap); };
    const cap = window.setTimeout(() => finish(true), max);
    evs.forEach((e) => addEventListener(e, poke, { passive: true }));
    poke();
  });
}

let engagedP: Promise<void> | undefined;
/** Resolves on the visitor's first scroll, touch, key or pointer press (at once if already scrolled). */
export function engaged() {
  return (engagedP ??= new Promise<void>((go) => {
    if (scrollY > 0) return go();
    const evs = ["scroll", "wheel", "touchstart", "keydown", "pointerdown"] as const;
    const once = () => { evs.forEach((e) => removeEventListener(e, once)); go(); };
    evs.forEach((e) => addEventListener(e, once, { passive: true }));
  }));
}
