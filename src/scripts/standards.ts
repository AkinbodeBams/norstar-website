// Drives product applications from scroll: ScrollTrigger progress → the existing Standards view on
// the shared stage (floating blocks) and the copy. Static tier: the copy and each block's still.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { USE_CASES as PROOFS } from "../content/block-uses"; // tiny module: three.js loads only when the scene starts
import { engaged, getQuality } from "./stage/quality";

gsap.registerPlugin(ScrollTrigger);

for (const section of document.querySelectorAll<HTMLElement>("[data-proof]")) {
  const track = section.querySelector<HTMLElement>(".proof-track")!;
  const lines = [...section.querySelectorAll<HTMLElement>("[data-line]")];
  const n = PROOFS.length, end = n - 0.6; // the last block hangs for a moment before the range
  let scene: { setProgress(p: number): void; progress(): number } | undefined;
  let loading = false, raw = 0, active = -1, raf = 0;
  section.dataset.enhanced = "true";

  ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", onUpdate: (st) => { raw = st.progress; scene?.setProgress(raw); run(); } });

  async function start() {
    if (scene || loading) return;
    loading = true;
    try {
      await engaged();
      const q = await getQuality();
      if (q.tier === "static") return;
      const [{ getStage }, { createProofView }] = await Promise.all([import("./stage/stage"), import("./catalogue/proof-scene")]);
      const stage = await getStage();
      if (!stage) return;
      const s = await createProofView(stage, PROOFS.map((p) => p.product), { section, track });
      s.setProgress(raw);
      scene = s;
      section.dataset.live = "true";
      run();
    } catch (error) {
      console.warn("Standards: showing still images.", error);
    } finally { loading = false; }
  }
  function update() {
    raf = 0;
    const p = scene ? scene.progress() : raw * end;
    const line = Math.max(0, Math.min(n - 1, Math.floor(p + 0.2)));
    if (line !== active) { active = line; lines.forEach((li, i) => (li.dataset.active = String(i === line))); }
    if (scene && Math.abs(scene.progress() - raw * end) > 0.001) run();
  }
  function run() { if (!raf) raf = requestAnimationFrame(update); }
  // Loads in idle time once the reader nears it (well before: it takes over from the story).
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  new IntersectionObserver(([e]) => { if (e.isIntersecting) { idle(() => void start()); run(); } }, { rootMargin: "150% 0px" }).observe(section);
  // Or earlier: a quarter of the way into the Meet story, while it builds the first house (light
  // frames, and well after the story's own setup on the first scroll). Compiling these programs
  // during the city beats (heavy frames queued ahead of the link) blocked the page on
  // integrated GPUs; doing it as the story starts made the scroll into it stall.
  const storyTrack = document.querySelector<HTMLElement>("[data-story] .story-track");
  if (storyTrack) ScrollTrigger.create({ trigger: storyTrack, start: () => `top+=${Math.round(storyTrack.offsetHeight * 0.24)} top`, once: true, onEnter: () => idle(() => void start()) });
  update();
}
