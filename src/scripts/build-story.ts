// Meet BlockForge controller: GSAP ScrollTrigger (fed by Lenis) turns the pinned track into
// progress; the story view on the shared stage eases toward it and drives the camera; the Meet
// copy and the eight lines follow the eased progress, so text and scene stay in step both ways.
// Stills (scene-only renders of each beat) are added only once the tier is known: on the static
// tier (reduced motion, no WebGL, very weak GPUs) all of them, crossfaded with scroll; on WebGL
// tiers one placeholder for the beat nearest the scroll position, shown while the 3D loads and
// removed once the live view's first frame is on screen. Old film frames are never shown.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { STORY, STORY_BEATS, STORY_LINE_STARTS } from "../content/story"; // tiny module: three.js loads only when the scene starts
import { engaged, getQuality } from "./stage/quality";

gsap.registerPlugin(ScrollTrigger);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const CATCH_UP = 0.3; // keep in step with film-scene.ts

// Page loaded (hero film and fonts in), then a quiet moment: when the story's 3D starts.
// On a reload or back/forward visit the browser restores the scroll position just after load:
// wait for it (or 1.2 s), so the view's first frame is at the restored position, not the top.
const nav = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
const restored = nav === "reload" || nav === "back_forward"
  ? () => new Promise<void>((done) => { const t = setTimeout(done, 1200); addEventListener("scroll", () => { clearTimeout(t); setTimeout(done, 150); }, { once: true, passive: true }); })
  : () => Promise.resolve();
const loadedAndIdle = new Promise<void>((go) => {
  const quietly = () => void restored().then(() => setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(() => go(), { timeout: 2000 }) : go()), 400));
  if (document.readyState === "complete") quietly(); else addEventListener("load", quietly, { once: true });
});

for (const section of document.querySelectorAll<HTMLElement>("[data-story]")) {
  const track = section.querySelector<HTMLElement>(".story-track")!;
  const meet = section.querySelector<HTMLElement>("[data-story-meet]")!;
  const lines = [...section.querySelectorAll<HTMLElement>("[data-line]")];
  const holder = section.querySelector<HTMLElement>(".story-beats")!;
  const urls: { d: string; m: string }[] = JSON.parse(section.dataset.beats || "[]");
  const hero = document.querySelector<HTMLElement>("[data-hero]");
  const heroMode = document.documentElement.dataset.heroMode === "3d";
  const narrow = matchMedia("(max-width: 760px)");
  let story: { setProgress(p: number): void; progress(): number } | undefined;
  let raw = 0, live = false, loading = false, near = heroMode, active = -2, raf = 0;
  let stillMode: "none" | "all" | "placeholder" = "none";
  let beats: HTMLImageElement[] = [];
  section.dataset.enhanced = "true";
  const tier = getQuality(); // started now: the stills wait on it, so it must not wait for idle time

  // Progress comes from the trigger itself, not only from scroll events: a reload with the
  // scroll restored, an anchor jump or a refresh all land with the right value.
  // A jump in progress (scroll restoration, reload, link) rather than steps from scrolling: the
  // visitor did not scroll in past the first still, so a late live view must not play forward.
  let jumped = false;
  // And the visitor's own first scroll input began above the story (not a reload or link landing).
  let inputFrom: number | undefined;
  const firstInput = () => { inputFrom ??= raw; ["wheel", "touchmove", "keydown"].forEach((e) => removeEventListener(e, firstInput)); };
  ["wheel", "touchmove", "keydown"].forEach((e) => addEventListener(e, firstInput, { passive: true }));
  const scrolledIn = () => !jumped && inputFrom !== undefined && inputFrom <= 0.005;
  const sync = (st: ScrollTrigger) => { if (Math.abs(st.progress - raw) > 0.05) jumped = true; raw = st.progress; story?.setProgress(raw); run(); };
  const trigger = ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", onUpdate: sync, onRefresh: sync });
  raw = trigger.progress;
  if (raw > 0.005) jumped = true; // opened inside the story
  addEventListener("pageshow", () => { trigger.update(); sync(trigger); }); // scroll restoration can land after this module runs

  // ---------- Stills ----------
  const srcOf = (i: number) => (narrow.matches ? urls[i]?.m : urls[i]?.d) ?? "";
  const beatAt = (p: number) => { let i = 0; while (i < STORY_BEATS.length - 1 && p > (STORY_BEATS[i] + STORY_BEATS[i + 1]) / 2) i++; return i; };
  const still = (i: number) => {
    const img = document.createElement("img");
    img.className = "story-beat";
    img.alt = "";
    img.width = 1600; img.height = 900;
    img.decoding = "async";
    img.loading = "lazy"; // the browser fetches it only near the story
    img.dataset.beat = String(i);
    holder.append(img);
    return img;
  };
  const load = (img: HTMLImageElement, i: number) => { const src = srcOf(i); if (src && img.getAttribute("src") !== src) img.src = src; };
  function stills(p: number) {
    if (stillMode === "placeholder" && !live) {
      // One image: the beat nearest the scroll position, until the live view takes over.
      // In the opening beats it stays on the first (blocks hanging) rather than stepping through
      // later beats: the live view then starts from that same image and plays forward.
      const i = beatAt(p < CATCH_UP && scrolledIn() ? 0 : p), img = beats[0];
      if (img.dataset.beat !== String(i)) img.dataset.beat = String(i);
      load(img, i);
      img.style.opacity = "1";
    } else if (stillMode === "all") {
      // Position among the beats: a soft crossfade between the two either side.
      let i = 0;
      while (i < STORY_BEATS.length - 2 && p > STORY_BEATS[i + 1]) i++;
      const t = clamp01((p - STORY_BEATS[i]) / (STORY_BEATS[i + 1] - STORY_BEATS[i]));
      const mix = clamp01((t - 0.55) / 0.4);
      if (near) { load(beats[i], i); load(beats[i + 1], i + 1); }
      beats.forEach((img, k) => (img.style.opacity = String(k === i ? 1 - mix : k === i + 1 ? mix : 0)));
    }
  }
  function staticTier() {
    section.dataset.tier = "static";
    beats.forEach((b) => b.remove());
    beats = urls.map((_, i) => still(i));
    stillMode = "all";
    run();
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

  // As soon as the tier is known (not waiting for the section's observer, which long tasks can
  // hold back): every still (static tier) or the one placeholder that covers the wait for the
  // first interaction and the 3D load. Both load lazily.
  async function cover() {
    const q = await tier;
    if (stillMode !== "none" || live || story) return;
    if (q.tier === "static") return staticTier();
    beats = [still(beatAt(raw))];
    stillMode = "placeholder";
    stills(raw);
  }

  async function start() {
    if (loading || story) return;
    loading = true;
    try {
      const q = await tier;
      if (q.tier === "static") return;
      // Not during the page's own load, but not waiting for the first scroll either: the story is
      // one screen below the hero, and the setup takes a few seconds, so it starts once the page
      // has loaded and gone idle. (Waiting for the first scroll meant the stills stood in, and
      // skipped from beat to beat, while a visitor scrolled into the section.)
      if (!heroMode) await Promise.race([engaged(), loadedAndIdle]);
      performance.mark("story:import");
      const [{ getStage }, { createStoryView }, { loadTextures }] = await Promise.all([import("./stage/stage"), import("./catalogue/film-scene"), import("./catalogue/geometry")]);
      void loadTextures(); // fetches alongside the stage set-up (the view awaits the same promise)
      performance.mark("stage:create");
      const stage = await getStage();
      performance.mark("stage:ready");
      if (!stage) return staticTier();
      // The view's first frame (and its shader compile) is at the progress the page is at now.
      trigger.update();
      if (Math.abs(trigger.progress - raw) > 0.05) jumped = true;
      raw = trigger.progress;
      story = await createStoryView(stage, { section, track, heroMode, hero, progress: raw, catchUp: scrolledIn() });
      story.setProgress(raw);
      // The view fades in once its first frame has rendered (section[data-live] set by the view);
      // the placeholder fades with .story-beats, then leaves the DOM.
      new MutationObserver((_, mo) => {
        if (section.dataset.live !== "true" || live) return;
        live = true;
        mo.disconnect();
        run();
        setTimeout(() => { beats.forEach((b) => b.remove()); beats = []; stillMode = "none"; }, 1000); // .story-beats fades out in 0.9 s
      }).observe(section, { attributes: true, attributeFilter: ["data-live"] });
    } catch (error) {
      console.warn("Build story: showing still images.", error);
      if (!live) staticTier();
    } finally { loading = false; }
  }

  // Heavy work waits for idle time near the section (or starts at once when the 3D hero is on).
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  if (heroMode) idle(() => void start());
  void loadedAndIdle.then(() => idle(() => void start()));
  new IntersectionObserver(([e]) => { near = e.isIntersecting || heroMode; if (near) { idle(() => void start()); run(); } }, { rootMargin: "60% 0px" }).observe(section);
  addEventListener("resize", () => run());
  void cover();
  update();
}
