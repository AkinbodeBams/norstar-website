// The shared 3D stage: one fixed, transparent WebGL canvas and one three.js renderer for the
// page's scroll scenes (the Meet story, then Standards). It sits above the particle field
// (ambient.ts, its own tiny canvas, so the hero never waits for three.js) and below the page
// copy. Only the view that owns the screen is drawn, and only when its image changed (scroll
// progress, time-driven motion, resize): a still scene costs nothing per frame, and the canvas
// simply keeps its last image. Nothing here paints a background: the clear is transparent,
// and distant geometry fades to alpha rather than to a fog colour, so the page background and
// the atmosphere layer behind it show through unchanged. The range studio and the Find us map
// keep their own small canvases (interactive, boxed) and draw only while on screen.
import {
  CustomBlending, HalfFloatType, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry,
  RawShaderMaterial, WebGLRenderTarget, WebGLRenderer, type PerspectiveCamera, type Scene,
} from "three";
import { applyRenderer, environment, LOOK } from "../catalogue/look";
import { setMaterialQuality } from "../catalogue/geometry";
import { warmPmrem, compileWithShadows } from "../catalogue/studio";
import { bus, type Attractor } from "./bus";
import { getQuality, onQualityChange, sampleFrame, type Quality } from "./quality";

export interface StageView {
  name: string;
  scene: Scene;
  camera: PerspectiveCamera;
  /** 0 = not shown. The strongest present view owns the screen. */
  presence(): number;
  /** Prepare the frame. Return true if the image changed and must be drawn. */
  frame(dt: number, time: number): boolean;
  resize(w: number, h: number): void;
  attractor?(): Attractor | null;
  /** Whole-view opacity (used to fade a view in once it is ready). */
  opacity?(): number;
  /** Called once the view's first frame is on screen. */
  onShown?(): void;
  setQuality?(q: Quality): void;
}

const BLIT_VS = `precision highp float;
attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// Post path only: un-premultiply, tone map and encode, premultiply again, so a dissolving view
// keeps its colours (the direct path gets the same order from three's own shader chunks).
const BLIT_FS = `precision highp float;
uniform sampler2D tDiffuse; uniform float uOpacity; varying vec2 vUv;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  float a = clamp(c.a, 0.0, 1.0);
  vec3 lit = a > 0.0001 ? c.rgb / a : vec3(0.0);
  vec3 rgb = sRGBTransferOETF(vec4(AgXToneMapping(lit), 1.0)).rgb * a;
  // Additive light (dust) carries colour without alpha: keep it, encoded as light.
  if (a <= 0.0001) rgb = sRGBTransferOETF(vec4(AgXToneMapping(c.rgb), 1.0)).rgb;
  gl_FragColor = vec4(rgb, a) * uOpacity;
}`;

type Stage = NonNullable<Awaited<ReturnType<typeof create>>>;
let pending: Promise<Stage | null> | undefined;
/** The page's stage, created on first request. Null on the static tier or without WebGL. */
export function getStage() { return (pending ??= create().catch((e) => { console.warn("Stage unavailable.", e); return null; })); }

async function create() {
  const q = await getQuality();
  performance.mark("stage:quality");
  if (q.tier === "static") return null;
  setMaterialQuality(q);
  const coarse = matchMedia("(pointer: coarse)").matches;
  const canvas = document.createElement("canvas");
  canvas.className = "stage3d";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: true, antialias: q.aa, powerPreference: "high-performance", stencil: false });
  applyRenderer(renderer, q);
  document.body.prepend(canvas);
  performance.mark("stage:renderer");
  const env = await environment(renderer, (pmrem, room) => warmPmrem(renderer, pmrem, room));

  // Post-processing (high tier) renders the view into a target, then this blit composites it.
  const blitMat = new RawShaderMaterial({
    vertexShader: BLIT_VS, fragmentShader: BLIT_FS, uniforms: { tDiffuse: { value: null }, uOpacity: { value: 1 }, toneMappingExposure: { value: LOOK.exposure } },
    transparent: true, depthTest: false, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  });
  const blit = new Mesh(new PlaneGeometry(2, 2), blitMat);
  blit.frustumCulled = false;
  const blitCam = new OrthographicCamera();
  const like = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  let post: import("./post").Post | undefined;

  const views: StageView[] = [];
  let time = 0, lastNow = performance.now(), raf = 0;
  let w = 1, h = 1, dpr = 1, dirty = true, shownView: StageView | undefined, last: StageView | undefined, blank = false;
  const resize = () => {
    w = innerWidth; h = Math.max(innerHeight, document.documentElement.clientHeight);
    dpr = Math.min(devicePixelRatio || 1, q.maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    like.setSize(Math.round(w * dpr), Math.round(h * dpr));
    post?.setSize(Math.round(w * dpr), Math.round(h * dpr));
    views.forEach((v) => v.resize(w, h));
    dirty = true;
    run();
  };
  addEventListener("resize", resize);

  const applyQuality = async (next: Quality, step?: string) => {
    if (step === "pixel ratio") resize();
    renderer.shadowMap.enabled = next.shadows !== "baked";
    renderer.shadowMap.needsUpdate = true;
    if ((next.post || next.ao) && !post) { const { createPost } = await import("./post"); post = createPost(renderer, like, next); resize(); }
    else if (post && !next.post && !next.ao) { post.dispose(); post = undefined; }
    else post?.setQuality(next);
    views.forEach((v) => v.setQuality?.(next));
    dirty = true;
    run();
  };
  onQualityChange((nq, step) => void applyQuality(nq, step));
  performance.mark("stage:env");
  await applyQuality(q);
  resize();

  function draw(dt: number) {
    let view: StageView | undefined, best = 0;
    for (const v of views) { const p = v.presence(); if (p > best) { best = p; view = v; } }
    if (view !== last) { dirty = true; last = view; }
    bus.attractor = view?.attractor?.() ?? null;
    if (!view) {
      if (!blank) { renderer.setRenderTarget(null); renderer.clear(); blank = true; }
      return false;
    }
    blank = false;
    time += dt;
    const changed = view.frame(dt, time);
    if (changed || dirty) {
      const opacity = view.opacity?.() ?? 1;
      if (post) {
        post.render(view.scene, view.camera);
        blitMat.uniforms.tDiffuse.value = post.texture();
        blitMat.uniforms.uOpacity.value = opacity;
        canvas.style.opacity = "1";
        renderer.setRenderTarget(null);
        renderer.clear();
        renderer.render(blit, blitCam);
      } else {
        canvas.style.opacity = String(opacity);
        renderer.setRenderTarget(null);
        renderer.render(view.scene, view.camera);
      }
      dirty = false;
      if (shownView !== view) { shownView = view; requestAnimationFrame(() => view!.onShown?.()); }
      return true;
    }
    return false;
  }
  function tick(now: number) {
    const dt = Math.min(0.05, (now - lastNow) / 1000 || 0);
    lastNow = now;
    const drew = draw(dt);
    if (drew) sampleFrame(dt);
    // Keep running while a view is on screen (it decides whether anything is drawn).
    raf = last && !document.hidden ? requestAnimationFrame(tick) : 0;
  };
  function run() { if (raf || document.hidden) return; lastNow = performance.now(); raf = requestAnimationFrame(tick); }
  document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else run(); });
  addEventListener("scroll", run, { passive: true }); // a view may come on screen
  requestAnimationFrame(() => canvas.classList.add("is-in"));
  if (/[?&]debug(&|$)/.test(location.search)) (window as unknown as { __stage: unknown }).__stage = { renderer, views, get last() { return last; } };

  return {
    renderer, env, quality: q, coarse,
    /** Hand-over state between views (the story tells Standards when it has finished). */
    flags: {} as Record<string, boolean>,
    size: () => ({ w, h }),
    add(view: StageView) { views.push(view); view.resize(w, h); view.setQuality?.(q); dirty = true; run(); },
    /** Compile a scene's programs (and its shadow pass) without drawing it. */
    compile: (scene: Scene, camera: PerspectiveCamera) => compileWithShadows(renderer, scene, camera),
    /** Draw now and read the canvas back in the same task (scene pixels only, alpha kept): still capture and load checks. */
    snapshot() { dirty = true; draw(0); return canvas.toDataURL("image/png"); },
  };
}
export type { Stage };
