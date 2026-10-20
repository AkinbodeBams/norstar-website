// The page's one particle field, from the hero to the footer, taken from the "Find us" map: a
// dotted surface (the map's dot grid) that flows toward the reader as the page scrolls, dust
// in depth layers (far grains smaller, fainter and slower with scroll, near ones larger), and
// a faint constellation of gold nodes joined by thin vector lines. Each section sets its own
// mood; crossing into a new section sends a gold sweep across the surface. The 3D view on
// screen can lend the dust an attractor (stage/bus.ts): part of it gathers into a slow orbit
// round the hanging blocks at the start of the story and round each Standards block.
// One small, transparent WebGL canvas (no three.js, so the hero never waits for it): light
// is added, alpha untouched, so the page background and atmosphere show through. It runs
// over the hero too (continuous edition), pauses while the tab is hidden, and draws one
// still frame for reduced motion.
import { bus } from "./stage/bus";
import { getQuality, onQualityChange } from "./stage/quality";

type Mood = { grid: number; dust: number; lines: number; lift: number };
const BASE: Mood = { grid: 0.8, dust: 0.75, lines: 0.6, lift: 0 };
const MOODS: Record<string, Partial<Mood>> = {
  hero: { grid: 0.55, dust: 1, lines: 0.55, lift: 0.1 },
  "meet-blockforge": { grid: 0.55, dust: 1, lines: 0.3 },
  standards: { grid: 0.6, dust: 0.9, lines: 0.75, lift: 0.4 },
  "block-uses": { grid: 0.6, dust: 0.9, lines: 0.75, lift: 0.4 },
  "product-range": { grid: 1, dust: 0.55, lines: 0.45, lift: 0.15 },
  norstar: { grid: 0.7, dust: 0.8, lines: 1, lift: 0.6 },
  enquiry: { grid: 0.5, dust: 0.45, lines: 0.35 },
  "find-us": { grid: 1, dust: 0.7, lines: 0.8, lift: 0.3 },
};

const GRID_VS = `
attribute vec2 aGrid;
uniform float uTime, uFlow, uAspect, uAmp, uSweep, uLift, uDpr, uGrid;
varying float vAlpha; varying float vGold;
void main() {
  float x = aGrid.x * 22.0;
  float d = 2.5 + fract(aGrid.y + uFlow) * 34.0;          // depth, wraps as the page scrolls
  float wave = sin(x * 0.32 + uTime * 0.55 + d * 0.22) * cos(d * 0.18 - uTime * 0.35) * 0.45 * uAmp;
  float sd = 2.5 + uSweep * 38.0;                          // the gold sweep travels into the distance
  float band = exp(-pow((d - sd) * 0.45, 2.0)) * step(uSweep, 0.999);
  float y = -2.6 + wave + band * 0.5 + uLift * 0.6;
  float f = 1.9;
  gl_Position = vec4(x * f / d / uAspect, y * f / d - 0.16, 0.0, 1.0);
  float nearFade = smoothstep(2.5, 5.5, d), farFade = 1.0 - smoothstep(10.0, 30.0, d);
  vGold = band;
  vAlpha = nearFade * farFade * (0.42 + 0.58 * band) * uGrid;
  gl_PointSize = max(1.2, (3.4 / sqrt(d)) * 2.4 * uDpr * (1.0 + band * 0.9));
}`;
const GRID_FS = `
precision mediump float;
varying float vAlpha; varying float vGold;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.15, length(c)) * vAlpha;
  gl_FragColor = vec4(mix(vec3(0.62, 0.71, 0.84), vec3(0.957, 0.804, 0.459), vGold), a);
}`;
const DUST_VS = `
attribute vec4 aSeed;
uniform float uTime, uScroll, uDpr, uDust, uPush, uAspect, uGather;
uniform vec3 uAttr; // attractor: x, y (clip space), radius (clip-space height units)
varying float vAlpha; varying float vWarm;
void main() {
  float depth = aSeed.z;                                   // 0 far ... 1 near
  float rise = uTime * (0.004 + 0.02 * depth) + uScroll * (0.00002 + 0.0002 * depth) + uPush * depth;
  float y = fract(aSeed.y + rise) * 2.2 - 1.1;
  float x = fract(aSeed.x + sin(uTime * 0.07 + aSeed.w * 6.28) * 0.015) * 2.2 - 1.1;
  // About two thirds of the grains answer an attractor, each on its own slow, tilted orbit.
  float joins = step(0.34, fract(aSeed.w * 3.71));
  float g = joins * smoothstep(0.0, 1.0, clamp(uGather * 1.6 - aSeed.y * 0.6, 0.0, 1.0));
  float dir = fract(aSeed.w * 9.1) > 0.5 ? 1.0 : -1.0;
  float ang = aSeed.x * 6.2832 + uTime * (0.08 + 0.22 * depth) * dir;
  float rad = uAttr.z * (0.35 + 1.05 * pow(fract(aSeed.y * 5.3 + aSeed.w), 0.8));
  vec2 orbit = uAttr.xy + vec2(cos(ang) * rad / uAspect, sin(ang) * rad * (0.38 + 0.25 * depth));
  orbit.y += sin(uTime * 0.6 + aSeed.w * 30.0) * 0.012;
  gl_Position = vec4(mix(vec2(x, y), orbit, g), 0.0, 1.0);
  float tw = sin(uTime * (0.6 + aSeed.w) + aSeed.w * 40.0);
  vAlpha = (0.3 + 0.7 * tw * tw) * (0.22 + 0.78 * depth * depth) * uDust * (1.0 + g * 0.6);
  vWarm = step(0.35, fract(aSeed.w * 7.13));
  gl_PointSize = (0.9 + 3.8 * depth * depth) * uDpr * (1.0 + g * 0.35);
}`;
const DUST_FS = `
precision mediump float;
varying float vAlpha; varying float vWarm;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vAlpha;
  gl_FragColor = vec4(mix(vec3(0.78, 0.85, 0.95), vec3(0.957, 0.804, 0.459), vWarm), a);
}`;
const LINE_VS = `
attribute vec2 aPos; attribute float aAlpha;
uniform vec2 uRes; uniform float uSize;
varying float vAlpha;
void main() {
  gl_Position = vec4(aPos / uRes * 2.0 - 1.0, 0.0, 1.0) * vec4(1.0, -1.0, 1.0, 1.0);
  gl_PointSize = uSize;
  vAlpha = aAlpha;
}`;
const LINE_FS = `
precision mediump float;
uniform float uRound;
varying float vAlpha;
void main() {
  float a = uRound > 0.5 ? smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5)) : 1.0;
  gl_FragColor = vec4(0.957, 0.804, 0.459, a * vAlpha);
}`;

function program(gl: WebGLRenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  const u = (name: string) => gl.getUniformLocation(p, name);
  return { p, u, a: (name: string) => gl.getAttribLocation(p, name) };
}

export async function startAmbient() {
  const q = await getQuality();
  const amount = q.tier === "static" ? 0.6 : Math.max(0.3, q.particles);
  const canvas = document.createElement("canvas");
  canvas.className = "ambient";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power", premultipliedAlpha: true });
  if (!ctx) return;
  const gl: WebGLRenderingContext = ctx;
  document.body.prepend(canvas);

  const coarse = matchMedia("(pointer: coarse)").matches;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const grid = program(gl, GRID_VS, GRID_FS), dust = program(gl, DUST_VS, DUST_FS), line = program(gl, LINE_VS, LINE_FS);

  // Dotted surface: columns × rows across a strip of ground.
  const gk = Math.sqrt(Math.min(1, amount + 0.2));
  const COLS = Math.round((coarse ? 54 : 84) * gk), ROWS = Math.round((coarse ? 40 : 60) * gk);
  const gridData = new Float32Array(COLS * ROWS * 2);
  for (let i = 0, k = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) { gridData[k++] = (i / (COLS - 1)) * 2 - 1; gridData[k++] = j / ROWS; }
  const gridBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
  gl.bufferData(gl.ARRAY_BUFFER, gridData, gl.STATIC_DRAW);

  // Dust: seeded once (x, y, depth, phase). Depth skews far, so the field reads as deep.
  const DUST = Math.round((coarse ? 300 : 560) * amount);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dustData = new Float32Array(DUST * 4);
  for (let i = 0; i < DUST * 4; i += 4) { dustData[i] = rnd(); dustData[i + 1] = rnd(); dustData[i + 2] = Math.pow(rnd(), 1.5); dustData[i + 3] = rnd(); }
  const dustBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
  gl.bufferData(gl.ARRAY_BUFFER, dustData, gl.STATIC_DRAW);

  // Constellation: drifting nodes in CSS pixels; neighbours closer than REACH are joined.
  const NODES = Math.round((coarse ? 26 : 46) * Math.min(1, amount + 0.3));
  const nodes = Array.from({ length: NODES }, () => ({ x: rnd(), y: rnd(), vx: (rnd() - 0.5) * 0.012, vy: (rnd() - 0.5) * 0.01, z: 0.3 + rnd() * 0.7 }));
  const maxSeg = (NODES * (NODES - 1)) / 2 + NODES;
  const lineData = new Float32Array(maxSeg * 2 * 3), nodeData = new Float32Array(NODES * 3);
  const lineBuf = gl.createBuffer(), nodeBuf = gl.createBuffer();

  // Light only adds: colour accumulates, alpha stays 0, so the canvas is transparent and the
  // page background (and atmosphere) behind it is untouched.
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  let w = 1, h = 1, dpr = 1;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, coarse ? 1.25 : 1.5, Math.max(1, q.maxDpr));
    w = innerWidth; h = Math.max(innerHeight, document.documentElement.clientHeight);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (!raf) draw(0);
  };

  // Mood follows the section under the middle of the screen.
  const mood: Mood = { ...BASE }, goal: Mood = { ...BASE };
  let sweep = 1, section = "";
  const sections = [...document.querySelectorAll<HTMLElement>("[data-hero], main section[id], footer")];
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      const id = (e.target as HTMLElement).id || ((e.target as HTMLElement).matches("[data-hero]") ? "hero" : "footer");
      if (id === section) continue;
      if (section) sweep = 0;
      section = id;
      Object.assign(goal, BASE, MOODS[id] ?? {});
      if (!raf) draw(0);
    }
  }, { rootMargin: "-50% 0px -50% 0px" });
  sections.forEach((s) => io.observe(s));

  const pointer = { x: -1e4, y: -1e4 };
  if (!coarse) addEventListener("pointermove", (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.x = pointer.y = -1e4; });

  // The quality governor can thin the dust (a random subset: the seeds are shuffled) and cap
  // the pixel ratio, without rebuilding anything.
  let dustDraw = DUST;
  onQualityChange((next, step) => {
    if (step === "particles") dustDraw = Math.max(1, Math.round(DUST * Math.min(1, next.particles / amount)));
    if (step === "pixel ratio") resize();
  });
  let time = 0, lastScroll = scrollY, velocity = 0, push = 0, flow = 0, gather = 0;
  const attr = { x: 0, y: 0, r: 0.3 };
  function draw(dt: number) {
    time += dt;
    const k = Math.min(1, dt * 1.6);
    for (const key of Object.keys(mood) as (keyof Mood)[]) mood[key] += (goal[key] - mood[key]) * (dt ? k : 1);
    if (sweep < 1) sweep = Math.min(1, sweep + dt / 1.8);
    const dy = scrollY - lastScroll;
    lastScroll = scrollY;
    velocity += (dy - velocity) * Math.min(1, dt * 6);
    push += velocity * 0.00003;
    flow = (scrollY / 2600 + time * 0.004) % 1; // the surface moves toward the reader as you scroll down
    // The attractor eases in and out, and glides when it moves, so grains never snap.
    const a = bus.attractor;
    gather += ((a ? a.strength : 0) - gather) * Math.min(1, dt * 1.4);
    if (a) {
      const ax = (a.x / w) * 2 - 1, ay = 1 - (a.y / h) * 2, ar = (a.r / h) * 2, sk = gather < 0.02 ? 1 : Math.min(1, dt * 3);
      attr.x += (ax - attr.x) * sk; attr.y += (ay - attr.y) * sk; attr.r += (ar - attr.r) * sk;
    }

    gl.clear(gl.COLOR_BUFFER_BIT);
    const aspect = w / h;

    gl.useProgram(grid.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
    gl.enableVertexAttribArray(grid.a("aGrid"));
    gl.vertexAttribPointer(grid.a("aGrid"), 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(grid.u("uTime"), time);
    gl.uniform1f(grid.u("uFlow"), -flow);
    gl.uniform1f(grid.u("uAspect"), Math.max(0.6, aspect));
    gl.uniform1f(grid.u("uAmp"), 1 + Math.min(2, Math.abs(velocity) * 0.04));
    gl.uniform1f(grid.u("uSweep"), sweep);
    gl.uniform1f(grid.u("uLift"), mood.lift);
    gl.uniform1f(grid.u("uDpr"), dpr);
    gl.uniform1f(grid.u("uGrid"), mood.grid);
    gl.drawArrays(gl.POINTS, 0, COLS * ROWS);
    gl.disableVertexAttribArray(grid.a("aGrid"));

    gl.useProgram(dust.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
    gl.enableVertexAttribArray(dust.a("aSeed"));
    gl.vertexAttribPointer(dust.a("aSeed"), 4, gl.FLOAT, false, 0, 0);
    gl.uniform1f(dust.u("uTime"), time);
    gl.uniform1f(dust.u("uScroll"), scrollY);
    gl.uniform1f(dust.u("uDpr"), dpr);
    gl.uniform1f(dust.u("uDust"), mood.dust);
    gl.uniform1f(dust.u("uPush"), push);
    gl.uniform1f(dust.u("uAspect"), aspect);
    gl.uniform1f(dust.u("uGather"), gather);
    gl.uniform3f(dust.u("uAttr"), attr.x, attr.y, attr.r);
    gl.drawArrays(gl.POINTS, 0, dustDraw);
    gl.disableVertexAttribArray(dust.a("aSeed"));

    // Constellation: move nodes (wrapping, with scroll parallax), then join near neighbours.
    const reach = Math.min(190, Math.max(120, w * 0.12)), parallax = scrollY * 0.06;
    const pts = nodes.map((n) => {
      n.x = (n.x + n.vx * dt + 1) % 1; n.y = (n.y + n.vy * dt + 1) % 1;
      return { x: n.x * w, y: (((n.y * (h + 200) - parallax * n.z) % (h + 200)) + h + 200) % (h + 200) - 100, z: n.z };
    });
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > reach) continue;
        const alpha = (1 - d / reach) * 0.42 * mood.lines * Math.min(a.z, b.z);
        lineData.set([a.x * dpr, a.y * dpr, alpha, b.x * dpr, b.y * dpr, alpha], s * 6); s++;
      }
      const pd = Math.hypot(a.x - pointer.x, a.y - pointer.y);
      if (pd < reach * 1.3) { const alpha = (1 - pd / (reach * 1.3)) * 0.55 * mood.lines; lineData.set([a.x * dpr, a.y * dpr, alpha, pointer.x * dpr, pointer.y * dpr, alpha], s * 6); s++; }
      nodeData.set([a.x * dpr, a.y * dpr, (0.45 + 0.55 * a.z) * mood.lines], i * 3);
    }
    gl.useProgram(line.p);
    gl.uniform2f(line.u("uRes"), canvas.width, canvas.height);
    const posA = line.a("aPos"), alA = line.a("aAlpha");
    gl.enableVertexAttribArray(posA); gl.enableVertexAttribArray(alA);
    if (s) {
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, lineData.subarray(0, s * 6), gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(posA, 2, gl.FLOAT, false, 12, 0);
      gl.vertexAttribPointer(alA, 1, gl.FLOAT, false, 12, 8);
      gl.uniform1f(line.u("uRound"), 0);
      gl.drawArrays(gl.LINES, 0, s * 2);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, nodeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, nodeData, gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(posA, 2, gl.FLOAT, false, 12, 0);
    gl.vertexAttribPointer(alA, 1, gl.FLOAT, false, 12, 8);
    gl.uniform1f(line.u("uRound"), 1);
    gl.uniform1f(line.u("uSize"), 3.2 * dpr);
    gl.drawArrays(gl.POINTS, 0, NODES);
    gl.disableVertexAttribArray(posA); gl.disableVertexAttribArray(alA);
  }

  let raf = 0, last = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (!bus.covered) draw(dt); // hidden behind a view that fills the screen: nothing to draw
    raf = requestAnimationFrame(tick);
  };
  const run = () => {
    if (raf || document.hidden || reduced.matches) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else run(); });
  reduced.addEventListener?.("change", () => { if (reduced.matches) { cancelAnimationFrame(raf); raf = 0; draw(0); } else run(); });
  addEventListener("resize", resize);
  resize();
  draw(0);
  requestAnimationFrame(() => canvas.classList.add("is-in"));
  run();
}
