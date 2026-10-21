// Our solutions: turns the page's scroll position into one continuous progress value over the
// [data-step] sections (0 at the first step's centre, 1 at the next, …) and hands it to the 3D
// scene, damped so a scroll wheel's steps become one glide. The scene loads only on WebGL tiers
// and without reduced motion; otherwise the page stays plain text. Loaded on this page only.
import { getQuality } from "./stage/quality";

const root = document.querySelector<HTMLElement>("[data-solutions]");
if (root && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  start(root).catch((e) => {
    console.warn("Solutions scene unavailable: plain layout.", e);
    delete root.dataset.enhanced;
  });
}

async function start(root: HTMLElement) {
  const q = await getQuality();
  if (q.tier === "static") return;
  const steps = [...root.querySelectorAll<HTMLElement>("[data-step]")];
  const host = root.querySelector<HTMLElement>(".sol-stage")!;
  root.dataset.enhanced = "true"; // reserves the scene's side of each step

  let centres: number[] = [];
  const measure = () => { centres = steps.map((s) => { const r = s.getBoundingClientRect(); return r.top + scrollY + r.height / 2; }); };
  const progress = () => {
    const c = scrollY + innerHeight / 2, n = centres.length;
    if (c <= centres[0]) return 0;
    for (let i = 0; i < n - 1; i++) if (c < centres[i + 1]) return i + (c - centres[i]) / (centres[i + 1] - centres[i]);
    return n - 1 + (c - centres[n - 1]) / (centres[n - 1] - centres[n - 2]); // past the last step: the scene fades
  };
  const sides = steps.map((s) => (s.dataset.side === "left" ? 1 : -1)); // scene opposite the copy

  measure();
  // The About us page shares this driver with its own scene (data-scene="about").
  const about = root.dataset.scene === "about";
  const create = about ? (await import("./about-scene")).createAboutScene : (await import("./solutions-scene")).createSolutionsScene;
  const scene = await create(host, { sides, progress: progress() });
  host.classList.add("is-in");

  let target = progress(), shown = target, raf = 0, last = 0;
  // The Shaders backlight joins once it is ready (high/medium with WebGPU only).
  let light: { set(p: number): void } | null = null;
  import("./solutions-light")
    .then((m) => m.createSolutionsLight(root.querySelector<HTMLElement>(".sol-light")!, sides, about ? m.ABOUT_LIGHT : undefined))
    .then((l) => { light = l; light?.set(shown); })
    .catch((e) => console.warn("Solutions light unavailable.", e));
  const tick = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    shown += (target - shown) * (1 - Math.exp(-dt * 6));
    if (Math.abs(target - shown) < 0.0005) shown = target;
    light?.set(shown);
    const moving = scene.frame(shown, dt);
    if ((shown !== target || moving) && !document.hidden) raf = requestAnimationFrame(tick);
    else last = 0;
  };
  const run = () => { if (!raf) raf = requestAnimationFrame(tick); };
  addEventListener("scroll", () => { target = progress(); run(); }, { passive: true });
  new ResizeObserver(() => { measure(); target = progress(); scene.resize(); run(); }).observe(root);
  document.addEventListener("visibilitychange", run);
  run();
}
