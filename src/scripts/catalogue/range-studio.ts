// Product range studio: single-product viewer plus the catalogue's stack-and-drop
// demonstration (physics loaded only when a stack is first requested).
import { Euler, PerspectiveCamera, Quaternion, Vector3, type MeshStandardMaterial, type Object3D } from "three";
import { products, type Product, type ProductId } from "../../data/products";
import { buildMesh, loadTextures, materialsFor, modelFor, recolour, type Model, type Pose, type ProductMaterials } from "./geometry";
import { createStudio, visibleLoop } from "./studio";

type Cannon = typeof import("cannon-es");
type Body = import("cannon-es").Body;
export type Mode = "single" | "stack";
interface Piece { mesh: Object3D; pose: Pose; body?: Body; from: number; delay: number }

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const still = document.documentElement.hasAttribute("data-capture"); // fallback-still capture mode
const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const easeBack = (t: number) => { const c = 1.4; t = Math.min(1, Math.max(0, t)) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };

export async function createRangeStudio(
  host: HTMLElement,
  initial: ProductId,
  events: { onState?: (s: { mode: Mode; fallen: boolean; busy: boolean }) => void } = {},
  catalogue: readonly Product[] = products,
) {
  await loadTextures();
  await nextFrame(); // the texture hand-off and the WebGL context get separate tasks
  const studio = await createStudio(host, { shadowSpan: 16 });
  await nextFrame(); // setup is split across frames so scrolling never stalls
  const { scene } = studio;
  const camera = new PerspectiveCamera(32, 1, 0.1, 300);
  const mats = new Map<ProductId, ProductMaterials>();
  const colourOf = new Map<ProductId, string>();
  for (const p of catalogue) if (p.colour) colourOf.set(p.id, p.colour);

  let id: ProductId = initial;
  let mode: Mode = "single";
  let pieces: Piece[] = [];
  let leaving: { mesh: Object3D; t: number }[] = [];
  let clock = 0, fallen = false, falling = false, fallT = 0, released = 0, shake = 0;
  let C: Cannon | undefined;
  let world: import("cannon-es").World | undefined;
  let contact: import("cannon-es").ContactMaterial | undefined;
  let concrete: import("cannon-es").Material | undefined;

  const product = () => catalogue.find((p) => p.id === id)!;
  const model = (): Model => { const p = product(); return modelFor(p.type, "size" in p && p.size === "6 inch" ? 6 : 9); };

  // Plus grade reuses the Standard geometry/texture but gets its own darkened copy of the
  // material (cloned, so the Standard block is not affected). `tone` multiplies the
  // texture: lower = darker.
  const tinted = (m: ProductMaterials, hex: string): ProductMaterials => {
    const tint = <T extends MeshStandardMaterial | undefined>(mat: T): T => {
      if (!mat) return mat;
      const c = mat.clone();
      c.color.set(hex);
      return c as T;
    };
    return { ...m, main: tint(m.main), base: tint(m.base) };
  };
  const materials = () => {
    let m = mats.get(id);
    if (!m) {
      const p = product();
      m = materialsFor(p.type, colourOf.get(id));
      if (p.tone) m = tinted(m, p.tone);
      mats.set(id, m);
    }
    return m;
  };

  // ---------- Camera: orbit with soft target ----------
  const view = { theta: 0.8, phi: 1.12, radius: 11, target: new Vector3(0, 1, 0) };
  const goal = { theta: 0.8, phi: 1.12, radius: 11, target: new Vector3(0, 1, 0) };
  let idleAt = 0, aspect = 1;
  const frame = () => {
    const m = model();
    if (mode === "single") {
      goal.radius = Math.max(8, m.radius * 5.4);
      goal.target.set(0, m.halfHeight * 0.9, 0);
      goal.phi = m.halfHeight < 0.4 ? 1.0 : 1.12;
    } else {
      const tall = m.poses === modelFor("concrete").poses;
      goal.radius = tall ? 27 : 19;
      goal.target.set(tall ? 0.5 : 0, tall ? 4.6 : 2.2, 0);
      goal.phi = tall ? 1.36 : 1.12;
    }
    if (aspect < 1) goal.radius /= Math.pow(aspect, 0.75);
    else if (aspect < 1.3) goal.radius *= 1.08;
  };
  studio.onResize((w, h) => { aspect = w / h; camera.aspect = aspect; camera.updateProjectionMatrix(); frame(); });

  // ---------- Pointer orbit (touch keeps vertical page scroll) ----------
  const el = studio.renderer.domElement;
  el.style.touchAction = "pan-y";
  const ptrs = new Map<number, { x: number; y: number; sx: number; dragging: boolean }>();
  let pinch = 0;
  el.addEventListener("pointerdown", (e) => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, dragging: e.pointerType === "mouse" }); if (e.pointerType === "mouse") el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!p.dragging && Math.abs(e.clientX - p.sx) > 8) { p.dragging = true; el.setPointerCapture(e.pointerId); }
    if (!p.dragging) return;
    idleAt = clock + 5;
    if (ptrs.size === 1) {
      goal.theta -= dx * 0.008;
      goal.phi = Math.min(1.5, Math.max(0.35, goal.phi - dy * 0.006));
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) goal.radius = Math.min(70, Math.max(5, goal.radius * (pinch / d)));
      pinch = d;
    }
    el.dataset.dragging = "true";
  });
  const end = (e: PointerEvent) => { ptrs.delete(e.pointerId); pinch = 0; delete el.dataset.dragging; };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("dblclick", () => { goal.theta = mode === "single" ? 0.8 : 0; frame(); });

  // ---------- Scene building ----------
  const emit = () => events.onState?.({ mode, fallen, busy: falling });
  function clearBodies() { if (world) for (const p of pieces) if (p.body) world.removeBody(p.body); }
  function place(p: Piece, k: number) { // k: 0 = start of entrance, 1 = rest pose
    const [x, y, z, rx, rz, ry = 0] = p.pose;
    p.mesh.position.set(x, y + (1 - easeBack(k)) * p.from, z);
    p.mesh.quaternion.setFromEuler(new Euler(rx, ry + (1 - ease(k)) * 0.6, rz, "ZXY"));
  }
  function build(animate: boolean) {
    for (const p of pieces) leaving.push({ mesh: p.mesh, t: 0 });
    clearBodies();
    const m = model(), mt = materials();
    const poses = mode === "single" ? m.poses.slice(0, 1) : m.poses;
    pieces = poses.map((pose, i) => {
      const mesh = buildMesh(m, mt);
      scene.add(mesh);
      return { mesh, pose, from: animate ? (mode === "single" ? 2.2 : 6 + i * 0.5) : 0, delay: animate ? clock + (mode === "single" ? 0.18 : 0.15 + i * 0.22) : -1 };
    });
    pieces.forEach((p) => place(p, animate ? 0 : 1));
    fallen = falling = false;
    frame();
    emit();
  }

  async function physics() {
    if (!C) {
      C = await import("cannon-es");
      world = new C.World({ gravity: new C.Vec3(0, -22, 0) });
      world.broadphase = new C.NaiveBroadphase();
      (world.solver as import("cannon-es").GSSolver).iterations = 25;
      world.allowSleep = true;
      concrete = new C.Material("concrete");
      contact = new C.ContactMaterial(concrete, concrete, { friction: 0.7, restitution: 0.05 });
      world.addContactMaterial(contact);
      const ground = new C.Body({ mass: 0, material: concrete });
      ground.addShape(new C.Plane());
      ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
      world.addBody(ground);
    }
    return C;
  }
  async function knock() {
    if (mode !== "stack" || falling || fallen) return;
    const Cn = await physics();
    const m = model(), P = m.physics;
    world!.gravity.set(0, P ? P.gravity : -22, 0);
    contact!.restitution = P ? P.rest : 0.05;
    contact!.friction = P ? P.fric : 0.7;
    for (const p of pieces) {
      place(p, 1);
      const body = new Cn.Body({ mass: 0, material: concrete, linearDamping: P ? P.lin : 0.05, angularDamping: P ? P.ang : 0.1 });
      body.allowSleep = !!P; body.sleepSpeedLimit = 0.25; body.sleepTimeLimit = 0.4;
      for (const s of m.shapes) body.addShape(new Cn.Box(new Cn.Vec3(...s.h)), new Cn.Vec3(...s.o));
      body.position.set(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z);
      const q = p.mesh.quaternion;
      body.quaternion.set(q.x, q.y, q.z, q.w);
      body.addEventListener("collide", (e: { contact: import("cannon-es").ContactEquation }) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (v > 2.5) shake = Math.max(shake, Math.min(P ? 1 : 0.45, v / (P ? 16 : 30)));
      });
      world!.addBody(body);
      p.body = body;
    }
    falling = true; fallT = 0; released = 0;
    emit();
  }
  function release(i: number, n: number) { // top first, each with its own push and spin
    const body = pieces[i].body!, P = model().physics;
    const sc = P ? P.scatter : 1, sp = P ? P.spin : 1;
    body.mass = P ? P.mass : 8; body.type = C!.Body.DYNAMIC; body.updateMassProperties(); body.wakeUp();
    const dir = n % 2 ? -1 : 1, rnd = () => Math.random() - 0.5;
    const k = (i === 0 ? 0.15 : 1) * sc, ks = (i === 0 ? 0.15 : 1) * sp;
    body.velocity.set(dir * (1.8 + Math.random()) * k, 0, rnd() * 2 * k);
    body.angularVelocity.set(rnd() * 3 * ks, rnd() * 2 * ks, -dir * (1 + Math.random()) * ks);
  }

  // ---------- Loop ----------
  const q = new Quaternion();
  const loop = (dt: number) => {
    clock += dt;
    for (const p of pieces) if (!p.body && p.delay >= 0) {
      const k = (clock - p.delay) / (mode === "single" ? 0.7 : 0.6);
      place(p, k);
      if (k >= 1) p.delay = -1;
    }
    leaving = leaving.filter((l) => {
      l.t += dt / 0.35;
      l.mesh.position.y -= dt * 6 * l.t;
      l.mesh.scale.setScalar(Math.max(0.001, 1 - ease(l.t) * 0.25));
      if (l.t >= 1) { scene.remove(l.mesh); return false; }
      return true;
    });
    if (falling && world) {
      fallT += dt;
      while (released < pieces.length && fallT >= released * 0.4) { release(pieces.length - 1 - released, released); released++; }
      world.step(1 / 120, dt, 6);
      for (const p of pieces) if (p.body) {
        p.mesh.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
        p.mesh.quaternion.copy(q.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w));
      }
      if (released === pieces.length && fallT > 3.2) { falling = false; fallen = true; emit(); }
    }
 if (mode === "single" && clock > idleAt && !still && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const speed = 0.8, wave = clock * speed;
      goal.theta += Math.cos(wave) * speed * 0.5 * dt;
      goal.phi += (0.92 - Math.sin(wave) * 0.4 - goal.phi) * Math.min(1, dt * 2);
    }   
     const s = 1 - Math.pow(0.0015, dt);
    view.theta += (goal.theta - view.theta) * s;
    view.phi += (goal.phi - view.phi) * s;
    view.radius += (goal.radius - view.radius) * s;
    view.target.lerp(goal.target, s);
    const sp = Math.sin(view.phi);
    camera.position.set(view.target.x + view.radius * sp * Math.sin(view.theta), view.target.y + view.radius * Math.cos(view.phi), view.target.z + view.radius * sp * Math.cos(view.theta));
    if (shake > 0.002) { camera.position.x += (Math.random() - 0.5) * shake * 0.7; camera.position.y += (Math.random() - 0.5) * shake * 0.7; shake *= 0.88; }
    camera.lookAt(view.target);
    studio.render(camera);
  };

  build(true);
  await nextFrame();
  for (const m of mats.values()) for (const mat of [m.main, m.base]) for (const t of [mat?.map, mat?.bumpMap]) if (t) studio.renderer.initTexture(t);
  await nextFrame();
  await studio.compile(camera);
  // One draw now, offscreen and in idle time: on the first real draw the GPU builds its
  // draw-time shader variants and the 2048 px shadow map (~170 ms on Windows/ANGLE), which
  // otherwise landed on the first visible frame as the user scrolled in.
  await nextFrame();
  const sp = Math.sin(goal.phi);
  camera.position.set(goal.target.x + goal.radius * sp * Math.sin(goal.theta), goal.target.y + goal.radius * Math.cos(goal.phi), goal.target.z + goal.radius * sp * Math.cos(goal.theta));
  camera.lookAt(goal.target);
  studio.render(camera);
  host.dataset.state = "ready";
  // The loop starts only now, as it already did when the studio warmed up offscreen: started
  // earlier, a visitor already at the section got frames that stalled on the setup above.
  const stop = visibleLoop(host, loop);

  return {
    select(next: ProductId) { if (next === id) return; id = next; if (mode === "single") goal.theta = view.theta; build(true); },
    setColour(hex: string) { colourOf.set(id, hex); const p = product(); recolour(materials(), p.type, hex); },
    setMode(m: Mode) { if (m === mode && !fallen) return; mode = m; goal.theta = m === "single" ? 0.8 : 0.15; idleAt = clock + 1; build(true); },
    knock,
    rebuild() { build(true); },
    rotate(rad: number) { goal.theta += rad; idleAt = clock + 6; },
    reset() { goal.theta = mode === "single" ? 0.8 : 0.15; frame(); },
    dispose() { stop(); clearBodies(); studio.dispose(); },
  };
}
export type RangeStudio = Awaited<ReturnType<typeof createRangeStudio>>;