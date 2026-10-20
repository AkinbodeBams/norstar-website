// One look for every 3D view on the page (story, standards, range): AgX tone mapping, image-
// based light from a RoomEnvironment, one warm key that casts soft shadows, a cool rim that
// lifts block edges off the navy, and a low hemisphere fill. Concrete materials live in
// geometry.ts (materialsFor) and read the same quality flags.
import {
  AgXToneMapping, CanvasTexture, Color, CustomBlending, DirectionalLight, HemisphereLight, OneFactor, OneMinusSrcAlphaFactor,
  PCFShadowMap, PMREMGenerator, SRGBColorSpace, Vector2, Vector3, type Material, type Scene, type Texture, type WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { Quality } from "../stage/quality";

export const LOOK = {
  exposure: 0.95,
  env: 0.3,
  hemi: { sky: 0xcfdcff, ground: 0x3a3428, intensity: 0.32 },
  key: { color: 0xfff0e2, intensity: 3.1, dir: [0.6, 0.62, 0.5] as const },
  rim: { color: 0x9cc2ff, intensity: 2.2, dir: [-0.6, 0.38, -0.7] as const },
};

/** The page background token, for anything that must match it exactly. */
export const PAGE_BG = new Color("#03173a");

export function applyRenderer(renderer: WebGLRenderer, q: Pick<Quality, "shadows" | "shadowSize">) {
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = LOOK.exposure;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0); // transparent: the page and its atmosphere show through
  renderer.shadowMap.enabled = q.shadows !== "baked";
  renderer.shadowMap.type = PCFShadowMap;
}

const envs = new WeakMap<WebGLRenderer, Promise<Texture>>();
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
/** One prefiltered RoomEnvironment per renderer, shared by every scene drawn with it. */
export function environment(renderer: WebGLRenderer, warm?: (pmrem: PMREMGenerator, room: RoomEnvironment) => Promise<() => void>) {
  let p = envs.get(renderer);
  if (!p) {
    p = (async () => {
      const pmrem = new PMREMGenerator(renderer), room = new RoomEnvironment();
      await nextFrame();
      const done = warm ? await warm(pmrem, room) : () => {};
      performance.mark("stage:pmrem-warm");
      const tex = pmrem.fromScene(room, 0.04).texture;
      done();
      pmrem.dispose();
      return tex;
    })();
    envs.set(renderer, p);
  }
  return p;
}

export interface Rig { key: DirectionalLight; rim: DirectionalLight; hemi: HemisphereLight; setShadows(q: Pick<Quality, "shadows" | "shadowSize">): void; aim(x: number, y: number, z: number, span: number): void }

/** Lights a scene. `span` is the half-size of the key light's shadow box around its target. */
export function createRig(scene: Scene, env: Texture, q: Pick<Quality, "shadows" | "shadowSize">, span = 15): Rig {
  scene.environment = env;
  scene.environmentIntensity = LOOK.env;
  const hemi = new HemisphereLight(LOOK.hemi.sky, LOOK.hemi.ground, LOOK.hemi.intensity);
  const key = new DirectionalLight(LOOK.key.color, LOOK.key.intensity);
  const rim = new DirectionalLight(LOOK.rim.color, LOOK.rim.intensity);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(hemi, key, key.target, rim, rim.target);
  let shadowSpan = 0;
  const rig: Rig = {
    key, rim, hemi,
    setShadows(q) {
      key.castShadow = q.shadows !== "baked";
      const size = q.shadowSize ?? (q.shadows === "soft" ? 2048 : 1024);
      if (key.shadow.mapSize.x !== size) { key.shadow.mapSize.set(size, size); key.shadow.map?.dispose(); key.shadow.map = null; }
      key.shadow.radius = q.shadows === "soft" ? 6 : 2.5;
      key.shadow.blurSamples = q.shadows === "soft" ? 16 : 8;
    },
    aim(x, y, z, s) {
      const [kx, ky, kz] = LOOK.key.dir, [rx, ry, rz] = LOOK.rim.dir, d = s * 3;
      key.target.position.set(x, y, z);
      key.position.set(x + kx * d, y + ky * d, z + kz * d);
      rim.target.position.set(x, y, z);
      rim.position.set(x + rx * d, y + ry * d, z + rz * d);
      if (Math.abs(s - shadowSpan) > s * 0.02) {
        shadowSpan = s;
        Object.assign(key.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: d * 2.2 });
        key.shadow.camera.updateProjectionMatrix();
      }
    },
  };
  rig.setShadows(q);
  rig.aim(0, 0, 0, span);
  return rig;
}

const sF = new Vector3(), sR = new Vector3(), sU = new Vector3(), UP = new Vector3(0, 1, 0);
/** Moves a directional light (and its target) so its shadow box sits on whole shadow-map
 *  texels. A box that slides with the camera otherwise resamples every frame, and shadow
 *  edges crawl and flicker. The shift is under one texel, so the lighting does not change. */
export function snapShadow(key: DirectionalLight) {
  const cam = key.shadow.camera, texel = (cam.right - cam.left) / key.shadow.mapSize.x;
  sF.subVectors(key.target.position, key.position).normalize();
  sR.crossVectors(sF, UP).normalize();
  sU.crossVectors(sR, sF);
  const t = key.target.position, a = t.dot(sR), b = t.dot(sU);
  const da = Math.round(a / texel) * texel - a, db = Math.round(b / texel) * texel - b;
  sR.multiplyScalar(da).addScaledVector(sU, db);
  key.target.position.add(sR);
  key.position.add(sR);
}

/** Shared fade controls for one view: `fade` dissolves the whole view into the page (0–1);
 *  `range` fades geometry out between two view distances (the far street meets the page
 *  background exactly, because it becomes the background rather than a fog colour). */
export interface Fade { fade: { value: number }; range: { value: Vector2 } }
export const createFade = (near = 1e5, far = 2e5): Fade => ({ fade: { value: 1 }, range: { value: new Vector2(near, far) } });

/** Premultiplied output with alpha from the view's fade. The material stays in the opaque
 *  list (depth-sorted, depth-writing) but blends over the particle layer drawn before it. */
export function makeFadeable<M extends Material>(m: M, f: Fade): M {
  m.premultipliedAlpha = true;
  m.blending = CustomBlending;
  m.blendSrc = m.blendSrcAlpha = OneFactor;
  m.blendDst = m.blendDstAlpha = OneMinusSrcAlphaFactor;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    s.uniforms.uFade = f.fade;
    s.uniforms.uFadeRange = f.range;
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", "uniform float uFade;\nuniform vec2 uFadeRange;\nvoid main() {")
      .replace("#include <premultiplied_alpha_fragment>", "gl_FragColor.a *= uFade * (1.0 - smoothstep(uFadeRange.x, uFadeRange.y, length(vViewPosition)));\n#include <premultiplied_alpha_fragment>");
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + "|fade";
  return m;
}

let blob: CanvasTexture | undefined;
/** Soft round contact shadow (dark centre, feathered edge), used under blocks on every tier. */
export function contactTexture() {
  if (blob) return blob;
  const n = 128, c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!, grad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.35, "rgba(0,0,0,0.75)");
  grad.addColorStop(0.7, "rgba(0,0,0,0.25)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, n, n);
  blob = new CanvasTexture(c);
  return blob;
}

let rect: CanvasTexture | undefined;
/** Soft rectangle (feathered on all sides) for baked shadows under walls and houses. */
export function footprintTexture() {
  if (rect) return rect;
  const n = 128, c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d")!;
  g.filter = "blur(12px)";
  g.fillStyle = "#000";
  g.fillRect(24, 24, n - 48, n - 48);
  rect = new CanvasTexture(c);
  return rect;
}
