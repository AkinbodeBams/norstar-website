// Drives the Meet story from scroll: eased playhead → Three.js film scene and copy.
import { FILM_LINE_STARTS, FILM_MEET_OUT } from "../content/story"; // tiny module: three.js loads only when the scene starts

for (const section of document.querySelectorAll<HTMLElement>("[data-story]")) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) continue;
  const host = section.querySelector<HTMLElement>("[data-story-canvas]")!;
  const track = section.querySelector<HTMLElement>(".story-track")!;
  const meet = section.querySelector<HTMLElement>("[data-story-meet]")!;
  const lines = [...section.querySelectorAll<HTMLElement>("[data-line]")];
  let scene: { setProgress(p: number): void } | undefined;
  let loading = false, near = false, raf = 0, current = -1, active = -2, top = 0, span = 1;
  section.dataset.enhanced = "true";

  const layout = () => { top = track.getBoundingClientRect().top + scrollY; span = Math.max(1, track.offsetHeight - innerHeight); };
  async function start() {
    if (scene || loading) return;
    loading = true;
    try {
      const { createFilmScene } = await import("./catalogue/film-scene");
      scene = await createFilmScene(host);
      layout();
    } catch (error) {
      host.dataset.state = "failed";
      section.dataset.enhanced = "false";
      console.warn("Build story: showing still images.", error);
    } finally { loading = false; }
  }
  function tick() {
    const p = Math.max(0, Math.min(1, (scrollY - top) / span));
    current = current < 0 ? p : current + (p - current) * 0.14;
    if (Math.abs(p - current) < 0.0003) current = p;
    scene?.setProgress(current);
    // Meet copy leaves as the blocks start to fall.
    const out = Math.max(0, Math.min(1, (current - FILM_MEET_OUT[0]) / (FILM_MEET_OUT[1] - FILM_MEET_OUT[0])));
    meet.style.opacity = String(1 - out);
    meet.style.transform = `translate3d(0, ${-out * 40}px, 0)`;
    meet.style.visibility = out >= 1 ? "hidden" : "visible";
    let line = -1;
    FILM_LINE_STARTS.forEach((s, i) => { if (current >= s) line = i; });
    if (line !== active) { active = line; lines.forEach((li, i) => (li.dataset.active = String(i === line))); }
    raf = near && !document.hidden ? requestAnimationFrame(tick) : 0;
  }
  const run = () => { if (!raf && near && !document.hidden) raf = requestAnimationFrame(tick); };
  // The scene loads in idle time once the reader nears it, so it never competes with the hero film.
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { idle(() => void start()); layout(); run(); } }, { rootMargin: "40% 0px" }).observe(section);
  new ResizeObserver(layout).observe(document.body);
  document.addEventListener("visibilitychange", run);
}
