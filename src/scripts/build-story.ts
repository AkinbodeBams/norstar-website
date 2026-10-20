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
import { engaged, getQuality, quiet } from "./stage/quality";

gsap.registerPlugin(ScrollTrigger);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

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
  const sync = (st: ScrollTrigger) => { raw = st.progress; story?.setProgress(raw); run(); };
  const trigger = ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", onUpdate: sync, onRefresh: sync });
  raw = trigger.progress;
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
      const i = beatAt(p), img = beats[0];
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
      if (!heroMode) await engaged(); // never during first load
      performance.mark("story:import");
      const [{ getStage }, { createStoryView }] = await Promise.all([import("./stage/stage"), import("./catalogue/film-scene")]);
      performance.mark("stage:create");
      await quiet(); // renderer and lighting setup are heavy one-off tasks: run them in a scroll pause
      const stage = await getStage();
      performance.mark("stage:ready");
      if (!stage) return staticTier();
      // The view's first frame (and its shader compile) is at the progress the page is at now.
      trigger.update();
      raw = trigger.progress;
      story = await createStoryView(stage, { section, track, heroMode, hero, progress: raw });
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
  new IntersectionObserver(([e]) => { near = e.isIntersecting || heroMode; if (near) { idle(() => void start()); run(); } }, { rootMargin: "60% 0px" }).observe(section);
  addEventListener("resize", () => run());
  void cover();
  update();
}
