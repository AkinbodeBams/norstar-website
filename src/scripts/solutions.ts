// Our solutions: turns the page's scroll position into one continuous progress value over the
// [data-step] sections (0 at the first step's centre, 1 at the next, …) and hands it to the 3D
// scene, damped so a scroll wheel's steps become one glide. The scene loads only on WebGL tiers
// and without reduced motion; otherwise the page stays plain text.
// About us shares this driver with its own scene (data-scene="about"). When that content is
// embedded in the home page (data-embed, right under Standards) the scene and its backlight are
// created only as the section approaches and shown only while it is on screen: the stage is a
// fixed full-viewport canvas, so without this it would show behind the home page's other
// sections. Hidden, its progress is snapped without rendering, so returning shows the section's
// own state, not a glide through every step in between.
import { getQuality } from "./stage/quality";
import { ABOUT_LIGHT, createSolutionsLight } from "./solutions-light";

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
  const lightEl = root.querySelector<HTMLElement>(".sol-light")!;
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
  // The About us content shares this driver with its own scene (data-scene="about").
  const about = root.dataset.scene === "about";
  const embed = root.hasAttribute("data-embed");

  interface Scene { frame(p: number, dt: number): boolean; resize(): void }
  let scene: Scene | null = null;
  let light: { set(p: number): void } | null = null;
  let target = progress(), shown = target, raf = 0, last = 0;
  let visible = !embed;

  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; };
  const setVisible = (v: boolean) => {
    visible = v;
    for (const el of [host, lightEl]) el.style.visibility = v ? "" : "hidden";
  };

  const boot = async () => {
    // Runtime-selected between the two pages' scenes, so each page loads only its own.
    const create = about ? (await import("./about-scene")).createAboutScene : (await import("./solutions-scene")).createSolutionsScene;
    scene = await create(host, { sides, progress: progress() });
    target = shown = progress();
    host.classList.add("is-in");

    // The Shaders backlight joins once it is ready (high/medium with WebGPU only); not awaited,
    // so the scene starts first. Its heavy Shaders chunk loads inside createSolutionsLight.
    createSolutionsLight(lightEl, sides, about ? ABOUT_LIGHT : undefined)
      .then((l) => { light = l; light?.set(shown); })
      .catch((e) => console.warn("Solutions light unavailable.", e));
    run();
  };

  const tick = (now: number) => {
    raf = 0;
    if (!scene) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    shown += (target - shown) * (1 - Math.exp(-dt * 6));
    if (Math.abs(target - shown) < 0.0005) shown = target;
    light?.set(shown);
    const moving = scene.frame(shown, dt);
    if ((shown !== target || moving) && !document.hidden) raf = requestAnimationFrame(tick);
    else last = 0;
  };
  const run = () => { if (!raf && scene) raf = requestAnimationFrame(tick); };

  if (embed) {
    setVisible(false);
    // Show only once the section itself is on screen: its top 18 % above the viewport bottom,
    // and gone once its bottom is 84 px above the top edge — a hash jump to #enquiry lands that
    // edge 72 px down (site.ts's -72 offset) and must count as left, not shown.
    new IntersectionObserver((es) => {
      const v = es.some((e) => e.isIntersecting);
      if (v === visible) return;
      setVisible(v);
      measure();
      target = progress();
      if (v) { if (scene) run(); else boot(); }
      else { shown = target; stop(); }
    }, { rootMargin: "-84px 0px -18% 0px" }).observe(root);
  } else {
    boot();
  }

  addEventListener("scroll", () => { target = progress(); if (visible) run(); else shown = target; }, { passive: true });
  new ResizeObserver(() => { measure(); target = progress(); scene?.resize(); if (visible) run(); else shown = target; }).observe(root);
  document.addEventListener("visibilitychange", run);
}
