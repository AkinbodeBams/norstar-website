// "Strength and standards": one catalogue block per beat, drawn as a view on the page's shared
// stage. Scroll drops each block in from above; it settles and hangs in the air, turning
// slowly, then falls away as the next arrives. The first block is already hanging when the
// view takes over: it is the hollow block the Meet story ended on (catalogue/handoff.ts holds
// the shared framing). The view stays put while its section scrolls in (the copy moves over
// it), and slides away with the section at the end.
import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, Vector3, type MeshStandardMaterial, type Object3D } from "three";
import { products, type ProductId } from "../../data/products";
import { buildMesh, loadTextures, materialsFor, modelFor } from "./geometry";
import { contactTexture, createRig } from "./look";
import { blockPose, FOV, ELEV, framing, HOVER, scaleFor, tiltFor } from "./handoff";
import type { Stage, StageView } from "../stage/stage";
import type { Quality } from "../stage/quality";

export async function createProofView(stage: Stage, ids: ProductId[], o: { section: HTMLElement; track: HTMLElement }) {
  await loadTextures();
  let q: Quality = stage.quality;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
  const target = new Vector3(0, HOVER - 0.2, 0);
  const rig = createRig(scene, stage.env, q, 9);
  rig.aim(0, 0, 0, 9);
  const floor = new Mesh(new PlaneGeometry(200, 200), new ShadowMaterial({ opacity: 0.26 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const contact = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false, opacity: 0.32, toneMapped: false, color: 0x000000 }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.01;
  contact.scale.setScalar(9 * 0.55);
  scene.add(contact);

  const blocks = ids.map((id) => {
    const p = products.find((x) => x.id === id)!;
    const model = modelFor(p.type, "size" in p && p.size === "6 inch" ? 6 : 9);
    const mesh = buildMesh(model, materialsFor(p.type, "colour" in p ? p.colour : undefined));
    const tilt = new Group(), spin = new Group();
    const [rx, rz] = tiltFor(p.type);
    tilt.rotation.set(rx, 0, rz);
    spin.scale.setScalar(scaleFor(model.radius));
    spin.add(mesh);
    tilt.add(spin);
    scene.add(tilt);
    const casters: Mesh[] = [];
    mesh.traverse((x) => { if ((x as Mesh).isMesh) casters.push(x as Mesh); });
    return { tilt, spin, casters };
  });

  // progress: beat units (0 → first block hanging, n-1 → last block hanging).
  let progress = 0, raw = 0, w = 1, h = 1, slide = 0;
  function draw(time: number) {
    const lastI = blocks.length - 1;
    let shadow = 0;
    blocks.forEach((b, i) => {
      let l = progress - i + 0.25;
      if (i === lastI) l = Math.min(l, 0.8); // the last block stays in the air
      const visible = l > -0.25 && l < 1.05;
      b.tilt.visible = visible;
      if (!visible) return;
      const pose = blockPose(i, l, time);
      b.tilt.position.set(0, pose.y, 0);
      b.spin.rotation.y = pose.turn;
      // Only a block near the frame casts: one still out of view above would leave a stray shadow.
      const casts = Math.abs(pose.y - HOVER) < 4.5;
      b.casters.forEach((m) => (m.castShadow = casts && q.shadows !== "baked"));
      if (casts) shadow = Math.max(shadow, 1 - Math.abs(pose.y - HOVER) / 4.5);
    });
    (contact.material as MeshBasicMaterial).opacity = (q.shadows === "baked" ? 0.55 : 0.32) * shadow;
  }
  function place() {
    const f = framing(w, h);
    camera.position.set(0, target.y + f.dist * ELEV, f.dist);
    camera.lookAt(target);
    camera.setViewOffset(w, h, f.offset[0], f.offset[1] - slide, w, h);
  }

  const n = ids.length, end = n - 0.6; // the last block hangs for a moment before the range
  const view: StageView = {
    name: "standards", scene, camera,
    presence() {
      const r = o.section.getBoundingClientRect();
      return stage.flags.storyDone && r.top < innerHeight && r.bottom > 0 ? 2 : 0;
    },
    frame(dt, time) {
      // While the section scrolls in, the first block holds; at the end the view leaves with it.
      const r = o.track.getBoundingClientRect();
      slide = Math.min(0, r.bottom - innerHeight);
      const target = Math.max(0, Math.min(end, raw * end));
      progress = Math.abs(target - progress) > 1.5 ? target : progress + (target - progress) * (1 - Math.exp(-dt * 6));
      draw(time);
      place();
      return true; // the hanging blocks sway on the shared clock: redraw every frame
    },
    resize(W, Hh) { w = W; h = Hh; camera.aspect = W / Hh; camera.updateProjectionMatrix(); place(); },
    attractor() {
      // Part of the dust orbits the hanging block.
      const c = new Vector3(0, HOVER, 0).project(camera);
      return { x: (c.x * 0.5 + 0.5) * w, y: (0.5 - c.y * 0.5) * h, r: Math.min(w, h) * 0.3, strength: 0.75 };
    },
    setQuality(next) { q = next; rig.setShadows(next); },
  };

  // Link every program (scene and shadow pass) before the first visible frame.
  blocks.forEach((b) => (b.tilt.visible = true));
  scene.traverse((x: Object3D) => {
    const mat = (x as Mesh).material as MeshStandardMaterial | undefined;
    for (const t of [mat?.map, mat?.bumpMap, mat?.roughnessMap]) if (t) stage.renderer.initTexture(t);
  });
  await stage.compile(scene, camera);
  draw(0);
  stage.add(view);
  return {
    view,
    /** 0–1 across the pinned track. */
    setProgress(p: number) { raw = p; },
    progress: () => progress,
  };
}
