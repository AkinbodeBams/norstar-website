// Meet BlockForge film: the generated house-building film, scrubbed by scroll on a
// canvas. Frames are fetched coarse-to-fine and decoded off the main thread; the
// playhead eases toward scroll and blends neighbouring frames, so motion never steps.
import { FILM_FPS, FILM_LINE_STARTS as LINE_STARTS, filmTime } from "../content/story";

for (const section of document.querySelectorAll<HTMLElement>("[data-film]")) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) continue;
  const count = Number(section.dataset.film);
  const track = section.querySelector<HTMLElement>(".story-track")!;
  const canvas = section.querySelector<HTMLCanvasElement>("[data-film-canvas]")!;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true })!;
  const meet = section.querySelector<HTMLElement>("[data-story-meet]")!;
  const lines = [...section.querySelectorAll<HTMLElement>("[data-line]")];
  const bars = [...section.querySelectorAll<HTMLElement>(".story-progress i")];
  let frames: (ImageBitmap | undefined)[] = new Array(count);
  section.dataset.enhanced = "true";

  const small = () => innerWidth < 900 || innerHeight > innerWidth;
  let dir = small() ? "m" : "d", generation = 0, started = false, near = false, raf = 0;
  let current = -1, drawn = -2, active = -2, top = 0, span = 1, last = 0;
  let edge = ["#0a1f45", "#0a1f45"]; // film's own top/bottom colours, sampled from the first frame
  let rect = { x: 0, y: 0, w: 0, h: 0 };

  async function load(i: number, gen: number) {
    if (frames[i]) return;
    try {
      const res = await fetch(`/media/meet/${dir}/f${String(i + 1).padStart(3, "0")}.webp`);
      const bmp = await createImageBitmap(await res.blob());
      if (gen !== generation) return bmp.close();
      frames[i] = bmp;
      drawn = -2;
    } catch { /* keep the nearest frame */ }
  }
  async function preload() {
    if (started) return;
    started = true;
    const gen = generation;
    await load(0, gen);
    if (frames[0]) { // average the film's top and bottom rows, so letterbox space matches the footage
      const c = new OffscreenCanvas(8, 8), x = c.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(frames[0], 0, 0, 8, 8);
      const row = (y: number) => { const d = x.getImageData(0, y, 8, 1).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } return `rgb(${r / 8 | 0},${gg / 8 | 0},${b / 8 | 0})`; };
      edge = [row(0), row(7)];
    }
    section.dataset.ready = "true";
    for (const step of [24, 12, 6, 3, 1]) {
      const batch: number[] = [];
      for (let i = 0; i < count; i += step) if (!frames[i]) batch.push(i);
      for (let k = 0; k < batch.length; k += 8) {
        if (gen !== generation) return;
        await Promise.all(batch.slice(k, k + 8).map((i) => load(i, gen)));
      }
    }
  }
  const nearest = (i: number) => {
    for (let d = 0; d < count; d++) {
      if (frames[i - d]) return frames[i - d];
      if (frames[i + d]) return frames[i + d];
    }
  };
  function layout() {
    const dpr = Math.min(devicePixelRatio, 1.25);
    canvas.width = Math.min(1920, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.round(canvas.width * (canvas.clientHeight / Math.max(1, canvas.clientWidth)));
    const cw = canvas.width, ch = canvas.height, f = frames[0], ir = f ? f.width / f.height : 16 / 9;
    let w: number, h: number;
    if (cw / ch >= ir) { w = cw; h = cw / ir; }              // landscape: cover
    else if (cw / ch > 0.9) { h = ch; w = ch * ir; }        // near-square: cover by height
    else { w = cw * 1.5; h = w / ir; }                       // portrait: wide crop, scene above the copy
    rect = { x: (cw - w) / 2, y: (ch - h) / 2 - (cw / ch < 0.9 ? ch * 0.12 : 0), w, h };
    top = track.getBoundingClientRect().top + scrollY;
    span = Math.max(1, track.offsetHeight - innerHeight);
    drawn = -2;
  }
  function draw(f: number) {
    const i = Math.floor(f), t = f - i, a = nearest(i);
    if (!a) return;
    ctx.globalAlpha = 1;
    // Space the frame leaves on tall phones takes the film's own edge colours, above and below.
    const mid = rect.y + rect.h / 2;
    ctx.fillStyle = edge[0]; ctx.fillRect(0, 0, canvas.width, mid);
    ctx.fillStyle = edge[1]; ctx.fillRect(0, mid, canvas.width, canvas.height - mid);
    ctx.drawImage(a, rect.x, rect.y, rect.w, rect.h);
    const b = t > 0.04 && frames[i + 1];
    if (b) { ctx.globalAlpha = t; ctx.drawImage(b, rect.x, rect.y, rect.w, rect.h); ctx.globalAlpha = 1; }
    // Tall screens: dissolve the frame's top and bottom edges into the surrounding colour (no hard box).
    if (rect.y > 0) {
      const fade = rect.h * 0.22;
      const top = ctx.createLinearGradient(0, rect.y, 0, rect.y + fade);
      top.addColorStop(0, edge[0]); top.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = top; ctx.fillRect(0, rect.y - 1, canvas.width, fade + 1);
      const bottom = ctx.createLinearGradient(0, rect.y + rect.h, 0, rect.y + rect.h - fade);
      bottom.addColorStop(0, edge[1]); bottom.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bottom; ctx.fillRect(0, rect.y + rect.h - fade, canvas.width, fade + 1);
    }
  }
  function tick(now: number) {
    const p = Math.max(0, Math.min(1, (scrollY - top) / span));
    const target = Math.min(count - 1, filmTime(p) * FILM_FPS);
    // Light catch-up only (scroll is already smoothed); per-ms so 60 and 120 Hz feel the same.
    const dt = Math.min(64, last ? now - last : 16.7); last = now;
    current = current < 0 ? target : current + (target - current) * (1 - Math.pow(0.45, dt / 16.7));
    if (Math.abs(target - current) < 0.01) current = target;
    if (Math.abs(current - drawn) > 0.008) { draw(current); drawn = current; }
    const out = Math.max(0, Math.min(1, (p - 0.055) / 0.045));
    meet.style.opacity = String(1 - out);
    meet.style.transform = `translate3d(0, ${-out * 40}px, 0)`;
    meet.style.visibility = out >= 1 ? "hidden" : "visible";
    let line = -1;
    LINE_STARTS.forEach((s, i) => { if (p >= s) line = i; });
    if (line !== active) { active = line; lines.forEach((li, i) => (li.dataset.active = String(i === line))); }
    bars.forEach((bar, i) => {
      const a = LINE_STARTS[i], b = LINE_STARTS[i + 1] ?? 1;
      bar.style.transform = `scaleX(${Math.max(0, Math.min(1, (p - a) / (b - a)))})`;
    });
    raf = near && !document.hidden ? requestAnimationFrame(tick) : 0;
  }
  const run = () => { if (!raf && near && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };

  new IntersectionObserver(([e]) => {
    near = e.isIntersecting;
    if (near) { void preload().then(layout); layout(); run(); }
  }, { rootMargin: "100% 0px" }).observe(section);
  document.addEventListener("visibilitychange", run);
  document.addEventListener("themechange", () => { layout(); });
  new ResizeObserver(() => {
    const d = small() ? "m" : "d";
    if (d !== dir) {
      dir = d; generation++;
      frames.forEach((f) => f?.close());
      frames = new Array(count); started = false;
      if (near) void preload();
    }
    layout();
  }).observe(canvas);
  new ResizeObserver(() => layout()).observe(document.body);
}
