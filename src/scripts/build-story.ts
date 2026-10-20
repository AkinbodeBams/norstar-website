// Meet BlockForge controller: GSAP ScrollTrigger (fed by Lenis) turns the pinned track into
// progress; the story view on the shared stage eases toward it and drives the camera; the Meet
// copy and the eight lines follow the eased progress, so text and scene stay in step both ways.
// Until the 3D view's first frame is on screen, and always on the static tier (reduced
// motion, no WebGL, very weak GPUs), pre-rendered stills of each beat crossfade with scroll
// instead. Old film frames are never shown.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { STORY, STORY_BEATS, STORY_LINE_STARTS } from "../content/story"; // tiny module: three.js loads only when the scene starts
import { engaged, getQuality } from "./stage/quality";

gsap.registerPlugin(ScrollTrigger);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

for (const section of document.querySelectorAll<HTMLElement>("[data-story]")) {
  const track = section.querySelector<HTMLElement>(".story-track")!;
  const meet = section.querySelector<HTMLElement>("[data-story-meet]")!;
  const lines = [...section.querySelectorAll<HTMLElement>("[data-line]")];
  const beats = [...section.querySelectorAll<HTMLImageElement>("[data-beat]")];
  const hero = document.querySelector<HTMLElement>("[data-hero]");
  const heroMode = document.documentElement.dataset.heroMode === "3d";
  const narrow = matchMedia("(max-width: 760px)");
  let story: { setProgress(p: number): void; progress(): number } | undefined;
  let raw = 0, live = false, loading = false, near = heroMode, active = -2, raf = 0;
  section.dataset.enhanced = "true";

  ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", onUpdate: (st) => { raw = st.progress; story?.setProgress(raw); run(); } });

  // ---------- Stills: load on demand, crossfade by progress ----------
  const srcOf = (img: HTMLImageElement) => (narrow.matches ? img.dataset.srcM : img.dataset.srcD) ?? img.src;
  const want = (i: number) => {
    const img = beats[i];
    if (!img) return;
    const src = srcOf(img);
    if (src && !img.dataset.loaded) { img.dataset.loaded = "1"; if (img.currentSrc !== src) img.src = src; }
  };
  function stills(p: number) {
    if (live || !beats.length) return;
    // Position among the beats: a soft crossfade between the two either side.
    let i = 0;
    while (i < STORY_BEATS.length - 2 && p > STORY_BEATS[i + 1]) i++;
    const t = clamp01((p - STORY_BEATS[i]) / (STORY_BEATS[i + 1] - STORY_BEATS[i]));
    const mix = clamp01((t - 0.55) / 0.4);
    if (near) { want(i); want(i + 1); }
    beats.forEach((img, k) => (img.style.opacity = String(k === i ? 1 - mix : k === i + 1 ? mix : 0)));
  }

  function update() {
    raf = 0;
    const p = live && story ? story.progress() : raw;
    // Meet copy leaves as the camera moves in.
    const [m0, m1] = STORY.meetOut;
    const out = clamp01((p - m0) / (m1 - m0));
    meet.style.opacity = String(1 - out);
    meet.style.transform = `translate3d(0, ${-out * 40}px, 0)`;
    meet.style.visibility = out >= 1 ? "hidden" : "visible";
    let line = -1;
    STORY_LINE_STARTS.forEach((s, i) => { if (p >= s) line = i; });
    if (line !== active) { active = line; lines.forEach((li, i) => (li.dataset.active = String(i === line))); }
    stills(p);
    // Keep following the eased progress until it settles.
    if (live && story && Math.abs(story.progress() - raw) > 0.0001 && near) run();
  }
  function run() { if (!raf) raf = requestAnimationFrame(update); }

  async function start() {
    if (loading || story) return;
    loading = true;
    try {
      if (!heroMode) await engaged(); // never during first load; the stills cover until ready
      const q = await getQuality();
      if (q.tier === "static") { section.dataset.tier = "static"; return; }
      const [{ getStage }, { createStoryView }] = await Promise.all([import("./stage/stage"), import("./catalogue/film-scene")]);
      const stage = await getStage();
      if (!stage) { section.dataset.tier = "static"; return; }
      const s = await createStoryView(stage, { section, track, heroMode, hero });
      s.setProgress(raw);
      story = s;
      // The view fades in once its first frame has rendered (section[data-live] set by the view).
      new MutationObserver(() => { if (section.dataset.live === "true" && !live) { live = true; run(); } }).observe(section, { attributes: true, attributeFilter: ["data-live"] });
    } catch (error) {
      section.dataset.tier = "static";
      console.warn("Build story: showing still images.", error);
    } finally { loading = false; }
  }

  // Heavy work waits for idle time near the section (or starts at once when the 3D hero is on).
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  if (heroMode) idle(() => void start());
  new IntersectionObserver(([e]) => { near = e.isIntersecting || heroMode; if (near) { idle(() => void start()); run(); } }, { rootMargin: "60% 0px" }).observe(section);
  addEventListener("resize", () => { beats.forEach((b) => delete b.dataset.loaded); run(); });
  update();
}
