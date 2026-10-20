// High tier only: screen-space AO (GTAO) where blocks meet, and a faint bloom on the brightest
// highlights. Runs on the view's own target, transparent background kept; the stage's blit
// does tone mapping and colour encoding afterwards. Loaded only when the tier asks for it.
import { Color, HalfFloatType, Vector2, WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

// A stray NaN/Inf from shading at grazing angles is one invisible pixel without bloom, but the
// bloom blur spreads it over the whole frame. Clean it before the bloom sees it.
const Sanitize = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0);
  gl_FragColor = clamp(c, 0.0, 64.0);
}`,
};
import type { Quality } from "./quality";

export function createPost(renderer: WebGLRenderer, like: WebGLRenderTarget, q: Quality) {
  const rt = new WebGLRenderTarget(like.width, like.height, { type: HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.renderToScreen = false;
  composer.setPixelRatio(1); // sizes are passed in device pixels
  const render = new RenderPass(undefined as unknown as Scene, undefined as unknown as PerspectiveCamera, undefined, new Color(0x000000), 0);
  composer.addPass(render);
  let ao: GTAOPass | undefined;
  const clean = new ShaderPass(Sanitize);
  const bloom = new UnrealBloomPass(new Vector2(like.width, like.height), 0.22, 0.45, 1.15);
  let current: Scene | undefined;
  function build(scene: Scene, camera: PerspectiveCamera) {
    current = scene;
    render.scene = scene;
    render.camera = camera;
    if (ao) { composer.removePass(ao); ao.dispose(); ao = undefined; }
    composer.removePass(clean);
    composer.removePass(bloom);
    if (q.ao) {
      ao = new GTAOPass(scene, camera, like.width, like.height);
      ao.blendIntensity = 0.85;
      ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.5, thickness: 1.2, scale: 1, samples: 12 });
      composer.addPass(ao);
    }
    if (q.post) { composer.addPass(clean); composer.addPass(bloom); }
  }
  return {
    render(scene: Scene, camera: PerspectiveCamera) {
      if (scene !== current) build(scene, camera);
      render.camera = camera;
      if (ao) ao.camera = camera;
      composer.render();
    },
    texture: () => composer.readBuffer.texture,
    setSize(w: number, h: number) { composer.setSize(w, h); },
    setQuality(next: Quality) { q = next; current = undefined; },
    dispose() { ao?.dispose(); bloom.dispose(); composer.dispose(); rt.dispose(); },
  };
}
export type Post = ReturnType<typeof createPost>;
