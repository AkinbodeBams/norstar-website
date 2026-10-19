// Meet BlockForge film: the generated house-to-street film, scrubbed by scroll on a
// canvas. Compressed frames are fetched around the scroll position first (ahead in the
// scroll direction), then coarse-to-fine for the rest. Only frames around the scroll
// target are decoded at full size (a decoded desktop frame is ~8 MB), with small previews
// of every 4th frame covering fast scrubs. The playhead eases toward scroll and blends
// neighbouring frames, so motion never steps.
import { FILM_FOCUS, FILM_FPS, FILM_LINE_STARTS as LINE_STARTS, FILM_MEET_OUT, filmTime } from "../content/story";

// Decode window around the scroll target: BACK frames behind, and ahead in the scroll
// direction as far as the playhead travels in LEAD seconds (at least AHEAD frames). Some
// stretches of the film pass at 200+ frames/s of scroll, faster than full frames decode,
// so the stride grows with speed: every frame when slow, every 2nd or 4th when fast
// (motion blends between them). The frame the playhead stops on is always decoded.
const AHEAD = 24, BACK = 8, SLACK = 8, LEAD = 0.35, MAX_STEP = 4, PREVIEW_STEP = 4, DECODES = 3;
const strideFor = (speed: number) => (speed > 100 ? 4 : speed > 40 ? 2 : 1);
// Fetch window around the scroll target, and how many requests run at once.
const FETCH_AHEAD = 48, FETCH_BACK = 16, FETCHES = 6;
const SWEEP: number[] = []; // coarse-to-fine order for frames outside the fetch window
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

for (const section of document.querySelectorAll<HTMLElement>("[data-film]")) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) continue;
  const count = Number(section.dataset.film);
  if (!SWEEP.length) {
    const seen = new Set<number>();
    for (const step of [24, 12, 6, 3, 1]) for (let i = 0; i < count; i += step) if (!seen.has(i)) { seen.add(i); SWEEP.push(i); }
  }
  const track = section.querySelector<HTMLElement>(".story-track")!;
  const canvas = section.querySelector<HTMLCanvasElement>("[data-film-canvas]")!;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true })!;
  const meet = section.querySelector<HTMLElement>("[data-story-meet]")!;
  const lines = [...section.querySelectorAll<HTMLElement>("[data-line]")];
  const bars = [...section.querySelectorAll<HTMLElement>(".story-progress i")];
  let blobs: (Blob | undefined)[] = new Array(count);
  let previews: (ImageBitmap | undefined)[] = new Array(count);
  let full = new Map<number, ImageBitmap>();
  const decoding = new Set<number>(), fetching = new Set<number>();
  section.dataset.enhanced = "true";

  const small = () => innerWidth < 900 || innerHeight > innerWidth;
  let dir = small() ? "m" : "d", generation = 0, started = false, near = false, raf = 0;
  let current = -1, goal = 0, way = 1, sweepAt = 0, drawn = -2, active = -2, top = 0, span = 1, last = 0, ir = 16 / 9;
  let speed = 0, step = 1, reach = AHEAD, lastTarget = -1; // speed: film frames per second of scroll
  let edge = ["#0a1f45", "#0a1f45"]; // film's own top/bottom colours, sampled from the first frame
  let rect = { x: 0, y: 0, w: 0, h: 0 };
  const center = () => Math.round(Math.max(0, current));
  const inFilm = (i: number) => i >= 0 && i < count;
  // Frames worth holding decoded: the scroll target and the playhead's frame, plus every
  // step-th frame in the window around the target.
  const keep = (i: number) => {
    const ahead = (i - goal) * way;
    return i === goal || i === center() || (i % step === 0 && ahead <= reach + SLACK && -ahead <= BACK + SLACK);
  };

  async function load(i: number, gen: number) {
    if (blobs[i]) return;
    try {
      const blob = await (await fetch(`/media/meet/${dir}/f${String(i + 1).padStart(3, "0")}.webp`)).blob();
      if (gen !== generation) return;
      blobs[i] = blob;
      if (i % PREVIEW_STEP === 0) {
        const p = await createImageBitmap(blob, { resizeWidth: dir === "d" ? 480 : 320, resizeQuality: "high" });
        if (gen !== generation) return p.close();
        previews[i] = p;
        if (!full.has(center())) drawn = -2;
      }
      pump();
    } catch { /* keep the nearest frame */ }
  }
  // Next frame to fetch: around the scroll target (ahead first), every 3rd frame over a
  // long reach and then the gaps nearby, since a full frame up to 2 away is drawn sharp;
  // otherwise the next one in coarse-to-fine order.
  function nextFetch() {
    const want = (i: number) => inFilm(i) && !blobs[i] && !fetching.has(i);
    for (const [step, ahead, back] of [[3, FETCH_AHEAD * 2, FETCH_BACK], [1, FETCH_AHEAD, FETCH_BACK / 2]]) {
      const from = goal - (goal % step); // stay on the same every-3rd grid as the playhead moves
      for (let d = 0; d <= ahead; d += step) {
        if (want(from + way * d)) return from + way * d;
        if (d && d <= back && want(from - way * d)) return from - way * d;
      }
    }
    for (; sweepAt < SWEEP.length; sweepAt++) if (want(SWEEP[sweepAt])) return SWEEP[sweepAt];
  }
  function fetchMore() {
    if (!started) return;
    const gen = generation;
    while (fetching.size < FETCHES) {
      const i = nextFetch();
      if (i === undefined) return;
      fetching.add(i);
      void load(i, gen).finally(() => { if (gen === generation) { fetching.delete(i); fetchMore(); } });
    }
  }
  // Decode full-size frames around the scroll target, ahead in the scroll direction, so
  // they are ready when the playhead arrives; release the rest.
  function pump() {
    const gen = generation, from = goal - (goal % step);
    for (const [i, bmp] of full) if (!keep(i)) { bmp.close(); full.delete(i); }
    const order = [goal];
    for (let d = 0; d <= reach; d += step) { order.push(from + way * d); if (d && d <= BACK) order.push(from - way * d); }
    for (const i of order) {
      if (decoding.size >= DECODES) break;
      const blob = blobs[i];
      if (!blob || full.has(i) || decoding.has(i)) continue;
      decoding.add(i);
      createImageBitmap(blob).then((bmp) => {
        decoding.delete(i);
        if (gen !== generation || !keep(i)) return bmp.close();
        full.set(i, bmp);
        if (Math.abs(i - current) <= MAX_STEP + 0.5) drawn = -2;
        pump();
      }, () => decoding.delete(i));
    }
  }
  async function preload() {
    if (started) return;
    started = true;
    const gen = generation;
    await load(0, gen);
    if (blobs[0]) { // average the film's top and bottom rows, so letterbox space matches the footage
      const tiny = await createImageBitmap(blobs[0], { resizeWidth: 8, resizeHeight: 8 });
      const c = new OffscreenCanvas(8, 8), x = c.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(tiny, 0, 0); tiny.close();
      const row = (y: number) => { const d = x.getImageData(0, y, 8, 1).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } return `rgb(${r / 8 | 0},${gg / 8 | 0},${b / 8 | 0})`; };
      edge = [row(0), row(7)];
      if (previews[0]) ir = previews[0].width / previews[0].height;
    }
    section.dataset.ready = "true";
    if (gen === generation) fetchMore();
  }
  // Full frames either side of f (within the widest stride), for blending.
  const below = (f: number) => { for (let i = Math.floor(f); i >= f - MAX_STEP; i--) if (full.has(i)) return i; };
  const above = (f: number) => { for (let i = Math.floor(f) + 1; i <= f + MAX_STEP; i++) if (full.has(i)) return i; };
  // Fallback image for frame i: a full frame nearby, then the nearest preview.
  const nearest = (i: number) => {
    for (let d = 0; d <= 2; d++) { const f = full.get(i - d) ?? full.get(i + d); if (f) return f; }
    for (let d = 0; d < count; d++) { const p = previews[i - d] ?? previews[i + d]; if (p) return p; }
  };
  function layout() {
    const dpr = Math.min(devicePixelRatio, 1.5);
    canvas.width = Math.min(1920, Math.round(canvas.clientWidth * dpr)); // frames are ≤1920 wide; more adds nothing
    canvas.height = Math.round(canvas.width * (canvas.clientHeight / Math.max(1, canvas.clientWidth)));
    const cw = canvas.width, ch = canvas.height;
    let w: number, h: number;
    if (cw / ch >= ir) { w = cw; h = cw / ir; }              // landscape: cover
    else if (cw / ch > 0.9) { h = ch; w = ch * ir; }        // near-square: cover by height
    else { w = cw * 1.5; h = w / ir; }                       // portrait: wide crop, scene above the copy
    rect = { x: (cw - w) / 2, y: (ch - h) / 2 - (cw / ch < 0.9 ? ch * 0.12 : 0), w, h };
    top = track.getBoundingClientRect().top + scrollY;
    span = Math.max(1, track.offsetHeight - innerHeight);
    ctx.imageSmoothingQuality = "high"; // resizing the canvas resets this
    drawn = -2;
  }
  function draw(f: number) {
    // The exact frame when it is decoded, else a blend of the decoded frames either side.
    const exact = Number.isInteger(f) && full.get(f);
    const lo = exact ? undefined : below(f), hi = exact || lo === undefined ? undefined : above(f);
    const a = exact || (lo !== undefined ? full.get(lo) : nearest(Math.round(f)));
    const b = hi !== undefined && full.get(hi), t = b ? (f - lo!) / (hi! - lo!) : 0;
    if (!a) return;    // Narrow screens crop the sides: centre on the house, then drift right as the street appears.
    const fx = 0.5 + (FILM_FOCUS[1] - 0.5) * smooth((f - FILM_FOCUS[0]) / (count - 1 - FILM_FOCUS[0]));
    rect.x = Math.min(0, Math.max(canvas.width - rect.w, canvas.width / 2 - rect.w * fx));
    ctx.globalAlpha = 1;
    // Space the frame leaves on tall phones takes the film's own edge colours, above and below.
    const mid = rect.y + rect.h / 2;
    ctx.fillStyle = edge[0]; ctx.fillRect(0, 0, canvas.width, mid);
    ctx.fillStyle = edge[1]; ctx.fillRect(0, mid, canvas.width, canvas.height - mid);
    ctx.drawImage(a, rect.x, rect.y, rect.w, rect.h);
    if (b && t > 0.04) { ctx.globalAlpha = t; ctx.drawImage(b, rect.x, rect.y, rect.w, rect.h); ctx.globalAlpha = 1; }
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
    // Playhead speed, smoothed over ~0.2 s (wheel steps arrive in bursts), sets the decode
    // stride and how far ahead to decode.
    const rate = lastTarget < 0 ? 0 : (Math.abs(target - lastTarget) * 1000) / dt;
    lastTarget = target;
    speed += (rate - speed) * (1 - Math.pow(0.5, dt / 200));
    step = strideFor(speed);
    reach = Math.max(AHEAD, Math.min(96, Math.round(speed * LEAD)));
    const g = Math.round(target);
    if (g !== goal) { way = g > goal ? 1 : -1; goal = g; fetchMore(); }
    pump();
    // Moving: blend neighbouring frames for smooth motion. At rest: one real frame, crisp.
    const shown = current === target ? Math.round(target) : current;
    if (Math.abs(shown - drawn) > 0.008) { draw(shown); drawn = shown; }
    const out = Math.max(0, Math.min(1, (p - FILM_MEET_OUT[0]) / (FILM_MEET_OUT[1] - FILM_MEET_OUT[0])));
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
      previews.forEach((f) => f?.close()); full.forEach((f) => f.close());
      blobs = new Array(count); previews = new Array(count); full = new Map(); decoding.clear(); fetching.clear(); sweepAt = 0; started = false;
      if (near) void preload();
    }
    layout();
  }).observe(canvas);
  new ResizeObserver(() => layout()).observe(document.body);
}
