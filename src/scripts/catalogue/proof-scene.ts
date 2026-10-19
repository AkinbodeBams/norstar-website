// "Strength and standards": one catalogue block per beat. Scroll drops each block in from
// above; it settles and hangs in the air, turning slowly, then falls away as the next
// arrives. Real catalogue models under the approved studio lighting.
import { Group, PerspectiveCamera, Vector3, type Mesh } from "three";
import { products, type ProductId } from "../../data/products";
import { buildMesh, loadTextures, materialsFor, modelFor } from "./geometry";
import { createStudio, visibleLoop } from "./studio";

const HOVER = 5.6;   // hang height above the shadow floor
const DROP_IN = 13;  // start height above the hover point
const DROP_OUT = 16; // fall distance on the way out
const FRAME_R = 2.5; // footprint radius each block is framed at

// Tilt towards the camera so the face that tells the product apart is visible:
// cores on hollow blocks, the outline on pavers, the split face on the square paver.
const TILT: Record<string, [number, number]> = {
  concrete: [0.5, -0.12], stone: [0.5, -0.12], lebanese: [0.55, -0.1],
  iblock: [0.45, -0.12], quad: [0.95, -0.08],
};
const PAVER_TILT: [number, number] = [1.0, -0.1];

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOutBack = (t: number) => { const s = 1.25, u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; };

export async function createProofScene(host: HTMLElement, ids: ProductId[]) {
  await loadTextures();
  const studio = await createStudio(host, { shadowSpan: 9, maxDpr: 1.5 });
  studio.floor.material.opacity = 0.26;
  const camera = new PerspectiveCamera(30, 1, 0.1, 200);
  const target = new Vector3(0, HOVER - 0.2, 0);

  const blocks = ids.map((id, i) => {
    const p = products.find((q) => q.id === id)!;
    const model = modelFor(p.type, "size" in p && p.size === "6 inch" ? 6 : 9);
    const mesh = buildMesh(model, materialsFor(p.type, "colour" in p ? p.colour : undefined));
    // Gentle normalisation: small pavers read larger, without matching a 9-inch block.
    const scale = Math.pow(FRAME_R / model.radius, 0.6);
    const tilt = new Group(), spin = new Group();
    const [rx, rz] = TILT[p.type] ?? PAVER_TILT;
    tilt.rotation.set(rx, 0, rz);
    spin.scale.setScalar(scale);
    spin.add(mesh);
    tilt.add(spin);
    studio.scene.add(tilt);
    const casters: Mesh[] = [];
    mesh.traverse((o) => { if ((o as Mesh).isMesh) casters.push(o as Mesh); });
    return { tilt, spin, casters, base: -0.6 + (i % 2 ? 0.25 : -0.15) };
  });

  // progress: beat units (0 → first block hanging, n-1 → last block hanging); may be
  // negative while the section scrolls in, so the first block drops on arrival.
  let progress = -1, time = 0;

  studio.onResize((w, h) => {
    const aspect = w / h;
    camera.aspect = aspect;
    // Matches the CSS: copy beside the block above 760 px, below it on phones.
    const side = w > 760;
    // Pull back so the turning block fits the width it has (about half of it beside the copy).
    const dist = Math.max(24, 3.7 / (Math.tan((15 * Math.PI) / 180) * aspect * (side ? 0.55 : 1)));
    camera.position.set(0, target.y + dist * 0.17, dist);
    camera.lookAt(target);
    // Beside the copy: hang the block right of centre. Phones: lift it above the copy.
    if (side) camera.setViewOffset(w, h, -w * 0.21, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    camera.updateProjectionMatrix();
    draw();
  });

  function draw() {
    const last = blocks.length - 1;
    blocks.forEach((b, i) => {
      let l = progress - i + 0.25; // 0–0.25 drop in, 0.25–0.8 hang, 0.8–1.05 fall away
      if (i === last) l = Math.min(l, 0.8); // the last block stays in the air
      const visible = l > -0.25 && l < 1.05;
      b.tilt.visible = visible;
      if (!visible) return;
      let y = HOVER, extra = 0;
      if (l < 0.25) {
        const e = clamp01((l + 0.25) / 0.5);
        y += (1 - easeOutBack(e)) * DROP_IN;
        extra = (1 - e) * 1.4;
      } else if (l > 0.8) {
        const f = clamp01((l - 0.8) / 0.25);
        y -= f * f * DROP_OUT;
        extra = -f * 0.5;
      }
      y += Math.sin(time * 1.1 + i) * 0.1; // hanging, not fixed
      b.tilt.position.set(0, y, 0);
      // Turns with scroll and sways a little; settles three-quarter on mid-hang.
      b.spin.rotation.y = b.base + (l - 0.5) * 1.5 + Math.sin(time * 0.35 + i) * 0.3 + extra;
      // Only a block near the frame casts: one still out of view above would leave a stray shadow.
      const casts = Math.abs(y - HOVER) < 4.5;
      b.casters.forEach((m) => (m.castShadow = casts));
    });
    studio.render(camera);
  }

  // Link every program (scene and shadow pass) before the first visible frame.
  blocks.forEach((b) => (b.tilt.visible = true));
  await studio.compile(camera);
  draw();
  host.dataset.state = "ready";
  const stop = visibleLoop(host, (dt) => { time += dt; draw(); });

  return {
    setProgress(p: number) { progress = p; },
    dispose() { stop(); studio.dispose(); },
  };
}
