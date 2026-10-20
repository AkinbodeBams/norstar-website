// The atmosphere: the page's one background, behind everything (the particle field and the 3D
// stage are transparent above it). A deep navy with a soft blue light that drifts as you
// scroll, and a whisper of grain, rendered by Shaders (shaders.com, WebGPU) on a fixed canvas.
// It is tuned to average out to the background token (#03173a): a slightly deeper base,
// lifted by the glow, so it never reads as a different colour from the flat CSS navy.
// The same composition exists as a static CSS gradient (.atmosphere in global.css), which is
// what shows first, on the low/static tiers, without WebGPU, or if Shaders fails.
// Medium tier: the shader renders only while scroll moves the light, then holds the frame.
import { engaged, getQuality, onQualityChange, type Quality } from "./quality";
import { bus } from "./bus";

// Colours and the light's path. Keep in step with the CSS fallback in global.css.
export const ATMOSPHERE = {
  base: "#00112d", // CSS uses #01112d; the grain lifts red by about 1
  glow: "#072251",
  glow2: "#041a44",
  // Light centre (0–1 of the viewport) at the top and at the bottom of the page.
  from: { x: 0.72, y: 0.3 },
  to: { x: 0.3, y: 0.62 },
};

export async function startAtmosphere() {
  const host = document.querySelector<HTMLElement>(".atmosphere");
  if (!host) return;
  let q: Quality = await getQuality();
  if (q.atmosphere === "css") return;
  // The Shaders runtime (its WGSL toolchain) is ~700 KB gzipped: it loads only once the visitor
  // is engaging with the page (first scroll, pointer move or key), never during first load. The
  // CSS twin underneath already shows the same composition, so nothing changes visibly at load.
  await engaged();
  // Last in line: its runtime is large to parse and its setup is heavy, and the CSS twin already
  // looks the same. It waits until the Meet story's 3D is live (or a while, if there is none),
  // so it never competes with the first scroll into the story.
  await new Promise<void>((go) => {
    const story = document.querySelector<HTMLElement>("[data-story]");
    const later = () => setTimeout(go, 2500);
    if (!story) return later();
    const mo = new MutationObserver(() => { if (story.dataset.live === "true") { mo.disconnect(); later(); } });
    mo.observe(story, { attributes: true, attributeFilter: ["data-live"] });
    if (story.dataset.live === "true") { mo.disconnect(); later(); }
    setTimeout(() => { mo.disconnect(); go(); }, 20000);
  });
  performance.mark("atmosphere:import");
  const { createShader, getWebGPUSupport } = await import("shaders/js");
  performance.mark("atmosphere:imported");
  if (!(await getWebGPUSupport()).supported) return; // no adapter: the CSS gradient stays

  const canvas = document.createElement("canvas");
  canvas.className = "atmosphere-canvas";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  host.appendChild(canvas);
  const at = (t: number) => ({ x: ATMOSPHERE.from.x + (ATMOSPHERE.to.x - ATMOSPHERE.from.x) * t, y: ATMOSPHERE.from.y + (ATMOSPHERE.to.y - ATMOSPHERE.from.y) * t });
  const animated = () => q.atmosphere === "animated";
  let failed = false;
  const shader = await createShader(canvas, {
    components: [{
      type: "FilmGrain", id: "grain", props: { strength: 0.035, bias: 1.2, animated: false },
      children: [
        { type: "SolidColor", id: "base", props: { color: ATMOSPHERE.base } },
        { type: "RadialGradient", id: "glow", props: { colorA: ATMOSPHERE.glow, colorB: "transparent", center: at(0), radius: 0.95, aspect: 1.35, colorSpace: "oklab" } },
        { type: "RadialGradient", id: "glow2", props: { colorA: ATMOSPHERE.glow2, colorB: "transparent", center: { x: 1 - at(0).x, y: 1 - at(0).y }, radius: 0.7, aspect: 1.2, colorSpace: "oklab", opacity: 0.7 } },
      ],
    }],
  }, {
    disableTelemetry: true,
    colorSpace: "srgb",
    onError: (reason) => { failed = true; console.warn("Atmosphere: CSS gradient only.", reason); canvas.remove(); },
  });
  performance.mark("atmosphere:created");
  if (failed || shader.getFailureReason()) return;
  document.addEventListener("visibilitychange", () => { if (document.hidden) shader.pause(); else if (animated()) shader.resume(); });
  requestAnimationFrame(() => canvas.classList.add("is-in"));

  // The light follows the page: scroll progress moves it, plus a slow drift on the high tier.
  let hold = 0, raf = 0, t0 = performance.now(), covered = false;
  const update = () => {
    raf = 0;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const p = Math.min(1, Math.max(0, scrollY / max));
    const drift = animated() ? Math.sin((performance.now() - t0) / 9000) * 0.04 : 0;
    const c = at(p);
    shader.update("glow", { center: { x: c.x + drift, y: c.y - drift * 0.5 }, radius: 0.95 - 0.15 * Math.sin(p * Math.PI) });
    shader.update("glow2", { center: { x: 1 - c.x, y: 1 - c.y + drift } });
    if (animated()) raf = requestAnimationFrame(update);
  };
  const onScroll = () => {
    if (bus.covered) { shader.pause(); covered = true; return; } // behind a view that fills the screen
    if (covered) { covered = false; if (animated()) shader.resume(); }
    if (q.atmosphere === "slow") {
      // Medium: render while the light moves, then hold the last frame.
      shader.resume();
      clearTimeout(hold);
      hold = window.setTimeout(() => shader.pause(), 450);
    }
    if (!raf) raf = requestAnimationFrame(update);
  };
  addEventListener("scroll", onScroll, { passive: true });
  if (!animated()) setTimeout(() => shader.pause(), 600);
  update();
  onQualityChange((next) => {
    q = next;
    if (q.atmosphere === "css") { shader.destroy(); canvas.remove(); removeEventListener("scroll", onScroll); }
    else if (q.atmosphere === "slow") { cancelAnimationFrame(raf); raf = 0; shader.pause(); }
  });
}
