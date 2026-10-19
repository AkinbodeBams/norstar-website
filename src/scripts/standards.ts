// Drives "Strength and standards" from scroll: eased playhead → floating blocks and copy.
import { PROOFS } from "../content/standards"; // tiny module: three.js loads only when the scene starts

for (const section of document.querySelectorAll<HTMLElement>("[data-proof]")) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) continue;
  const host = section.querySelector<HTMLElement>("[data-proof-canvas]")!;
  const track = section.querySelector<HTMLElement>(".proof-track")!;
  const lines = [...section.querySelectorAll<HTMLElement>("[data-line]")];
  const n = PROOFS.length, end = n - 0.6; // the last block hangs for a moment before the range
  let scene: { setProgress(p: number): void } | undefined;
  let loading = false, near = false, raf = 0, current = Number.NaN, active = -1, top = 0, beat = 1, lead = 0;
  section.dataset.enhanced = "true";

  const layout = () => {
    top = track.getBoundingClientRect().top + scrollY;
    const span = Math.max(1, track.offsetHeight - innerHeight);
    beat = span / end;
    lead = beat * 0.5; // the first block drops in while the section scrolls into view
  };
  async function start() {
    if (scene || loading) return;
    loading = true;
    try {
      const { createProofScene } = await import("./catalogue/proof-scene");
      scene = await createProofScene(host, PROOFS.map((p) => p.product));
      layout();
    } catch (error) {
      host.dataset.state = "failed";
      console.warn("Standards: showing still images.", error);
    } finally { loading = false; }
  }
  function tick() {
    const p = Math.max(-lead, Math.min(end * beat, scrollY - top)) / beat;
    current = Number.isNaN(current) ? p : current + (p - current) * 0.14;
    if (Math.abs(p - current) < 0.0005) current = p;
    scene?.setProgress(current);
    const line = Math.max(0, Math.min(n - 1, Math.floor(current + 0.2)));
    if (line !== active) { active = line; lines.forEach((li, i) => (li.dataset.active = String(i === line))); }
    raf = near && !document.hidden ? requestAnimationFrame(tick) : 0;
  }
  const run = () => { if (!raf && near && !document.hidden) raf = requestAnimationFrame(tick); };
  // Loads in idle time once the reader nears it, so it never competes with the film above.
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { idle(() => void start()); layout(); run(); } }, { rootMargin: "60% 0px" }).observe(section);
  new ResizeObserver(layout).observe(document.body);
  document.addEventListener("visibilitychange", run);
}
