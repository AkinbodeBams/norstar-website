// Strength and standards: ScrollTrigger progress over the pinned track → one point at a time.
// Each picture rises in from below, settles (a slight tilt, then level), drifts in depth and
// lifts away as the next arrives; its copy cross-fades beside it. Reduced motion or no JS keeps
// the plain list (pictures with their copy, in order).
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

for (const section of document.querySelectorAll<HTMLElement>("[data-standards]")) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) continue;
  const track = section.querySelector<HTMLElement>(".quality-track")!;
  const items = [...section.querySelectorAll<HTMLElement>("[data-point]")];
  const figs = items.map((li) => li.querySelector<HTMLElement>(".quality-figure")!);
  const n = items.length, span = n - 1 + 0.5; // the last point holds for a moment before the link
  let target = 0, shown = 0, active = -1, raf = 0, last = 0, onScreen = false;
  section.dataset.enhanced = "true";
  // Every picture is on the track from the start: load them all lazily-but-early.
  section.querySelectorAll("img").forEach((img) => (img.loading = "eager"));
  // Clips: fetched as their point approaches, played only while it is on screen (Save-Data: poster).
  const clips = figs.map((fig) => fig.querySelector<HTMLVideoElement>("video"));
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  function clip(i: number, d: number, vis: number) {
    const v = clips[i];
    if (!v || saveData) return;
    if (!v.src && d > -1.4) v.src = (innerWidth < 900 ? v.dataset.srcSmall : v.dataset.srcLarge) ?? "";
    const play = onScreen && !document.hidden && vis > 0.3;
    if (play && v.paused) void v.play().catch(() => {});
    else if (!play && !v.paused) v.pause();
  }

  ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", onUpdate: (st) => { target = st.progress * span; run(); }, onRefresh: (st) => { target = shown = st.progress * span; run(); } });

  function draw(p: number) {
    const phone = innerWidth < 900;
    figs.forEach((fig, i) => {
      const d = p - i; // < 0: still to come (below), 0: centre, > 0: gone (above)
      const vis = 1 - smooth((Math.abs(d) - 0.18) / 0.5);
      clip(i, d, vis);
      if (vis <= 0) { fig.style.visibility = "hidden"; return; }
      const side = items[i].dataset.side === "left" ? -1 : 1;
      const y = -d * (phone ? 34 : 46);                  // vh: rises through the frame
      const x = phone ? 0 : side * d * -2.5;             // vw: a slight diagonal drift
      const s = 0.9 + 0.1 * (1 - smooth(Math.abs(d)));   // full size at the centre
      const r = d * side * (phone ? -2 : -4);            // deg: tilts in, levels, tilts out
      fig.style.visibility = "visible";
      fig.style.opacity = String(vis);
      fig.style.transform = `translate3d(${x}vw, ${y}vh, 0) rotate(${r}deg) scale(${s})`;
    });
    const line = clamp(Math.round(p), 0, n - 1);
    if (line !== active) { active = line; items.forEach((li, i) => (li.dataset.active = String(i === line))); }
  }
  // Damped follow: a scroll wheel's steps become one glide.
  function tick(now: number) {
    raf = 0;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    shown += (target - shown) * (1 - Math.exp(-dt * 10));
    if (Math.abs(target - shown) < 0.0005) shown = target;
    draw(shown);
    if (shown !== target && onScreen) raf = requestAnimationFrame(tick);
    else last = 0;
  }
  function run() { if (!raf && onScreen) raf = requestAnimationFrame(tick); }
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) run(); else { shown = target; draw(shown); } }).observe(track);
  addEventListener("resize", () => draw(shown));
  document.addEventListener("visibilitychange", () => draw(shown));
  draw(0);
}
