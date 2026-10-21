// Our solutions: the light behind the 3D scene, rendered by Shaders (shaders.com, WebGPU) on its
// own fixed canvas between the page's atmosphere and the scene. Soft gold work-light rays fall
// on the subject, a cool pool of light lifts the concrete off the navy (brightest for the drawn
// plan), and a faint warm pool sits under it. All three follow the scene's side and change by
// step, from the same scroll progress as the scene. Same tiers as the atmosphere: animated on
// high, rendered only while the progress moves on medium, absent on low/static or without
// WebGPU (the scene simply has no backlight). The Shaders runtime is the chunk the atmosphere
// already loads, so this adds no download.
import { engaged, getQuality } from "./stage/quality";

// Per step: ray strength, cool pool, warm pool.
const KEYS = [
  [0.22, 0.55, 0.1],
  [0.1, 0.45, 0.05],
  [0.05, 0.9, 0],
  [0.18, 0.45, 0.1],
  [0.24, 0.4, 0.14],
  [0.2, 0.5, 0.1],
];
/** The About us page's own keys (eight steps) and where the light fades out. */
export const ABOUT_LIGHT = {
  end: 20.9,
  keys: [
    [0.22, 0.55, 0.1],
    [0.1, 0.45, 0.05],
    [0.12, 0.5, 0.06],
    [0.14, 0.5, 0.08],
    [0.2, 0.45, 0.14],
    [0.12, 0.55, 0.06],
    [0.2, 0.45, 0.12],
    [0.1, 0.85, 0],
    ...Array.from({ length: 13 }, () => [0.12, 0.7, 0.05]),
  ],
};
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export async function createSolutionsLight(host: HTMLElement, sides: number[], opts: { keys: number[][]; end: number } = { keys: KEYS, end: 5.2 }) {
  const keys = opts.keys;
  const q = await getQuality();
  if (q.atmosphere === "css") return null;
  await engaged();
  const { createShader, getWebGPUSupport } = await import("shaders/js");
  if (!(await getWebGPUSupport()).supported) return null;

  const canvas = document.createElement("canvas");
  canvas.style.width = canvas.style.height = "100%";
  host.appendChild(canvas);
  const animated = q.atmosphere === "animated";
  let failed = false;
  const shader = await createShader(canvas, {
    components: [
      { type: "RadialGradient", id: "cool", props: { colorA: "#123d7d", colorB: "transparent", center: { x: 0.7, y: 0.5 }, radius: 0.62, aspect: 1.4, colorSpace: "oklab", opacity: 0 } },
      { type: "RadialGradient", id: "warm", props: { colorA: "#f4cd75", colorB: "transparent", center: { x: 0.7, y: 0.68 }, radius: 0.32, aspect: 2.2, colorSpace: "oklab", opacity: 0 } },
      { type: "Godrays", id: "rays", props: { center: { x: 0.76, y: -0.12 }, density: 0.35, intensity: 0.55, spotty: 0.25, speed: animated ? 0.12 : 0, rayColor: "#f4cd75", backgroundColor: "transparent", opacity: 0 } },
    ],
  }, {
    disableTelemetry: true,
    colorSpace: "srgb",
    onError: (reason) => { failed = true; console.warn("Solutions light unavailable.", reason); canvas.remove(); },
  });
  if (failed || shader.getFailureReason()) return null;
  requestAnimationFrame(() => host.classList.add("is-in"));
  document.addEventListener("visibilitychange", () => { if (document.hidden) shader.pause(); else if (animated) shader.resume(); });

  let hold = 0, last = NaN;
  return {
    set(p: number) {
      if (p === last) return;
      last = p;
      const n = keys.length, pc = clamp(p, 0, n - 1), i = Math.min(Math.floor(pc), n - 2), f = smooth(pc - i);
      const [rays, cool, warm] = keys[i].map((v, k) => lerp(v, keys[i + 1][k], f));
      const side = lerp(sides[i] ?? 1, sides[i + 1] ?? 1, f);
      const phone = innerWidth < 900;
      const x = phone ? 0.5 : 0.5 + side * 0.2, y = phone ? 0.3 : 0.5;
      const fade = 1 - smooth((p - opts.end) / 0.5);
      shader.update("cool", { center: { x, y }, opacity: cool * fade });
      shader.update("warm", { center: { x, y: y + (phone ? 0.12 : 0.18) }, opacity: warm * fade });
      shader.update("rays", { center: { x: x + 0.06, y: -0.12 }, opacity: rays * fade });
      if (!animated) {
        // Medium: render while the light moves, then hold the last frame.
        shader.resume();
        clearTimeout(hold);
        hold = window.setTimeout(() => shader.pause(), 450);
      }
    },
  };
}
