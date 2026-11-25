// Service areas: a line-drawn schematic map. Lekki is the hub, arcs run to each area, and the
// areas take turns being highlighted (hover or focus on the list takes over).
import {
  BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Scene, SphereGeometry, TubeGeometry, CatmullRomCurve3, Vector3, WebGLRenderer,
} from 'three';

// Schematic positions (x east, z south). Not survey data.
const POS: Record<string, [number, number]> = {
  lekki: [-2.6, 0.6], ikota: [-1.4, -0.2], ilaje: [-0.3, -1.3],
  ajah: [0.5, 0.4], ogombo: [1.2, -1.5], sangotedo: [2.0, 0.2], ibeju: [3.7, 0.9],
};
const SPINE = ['lekki', 'ajah', 'sangotedo', 'ibeju']; // the main road through the area
const CX = 0.55, CZ = -0.2; // scene centre

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => { n = clamp(n); return n * n * (3 - 2 * n); };

function tube(parent: Group, pts: Vector3[], mat: MeshBasicMaterial, width = .012, closed = false) {
  const curve = new CatmullRomCurve3(pts, closed, 'centripetal');
  const mesh = new Mesh(new TubeGeometry(curve, Math.max(32, pts.length * 8), width, 5, closed), mat);
  parent.add(mesh);
  return mesh;
}
function circle(parent: Group, r: number, y: number, mat: MeshBasicMaterial, width: number) {
  const pts = Array.from({ length: 40 }, (_, i) => {
    const a = i * Math.PI * 2 / 40;
    return V(Math.cos(a) * r, y, Math.sin(a) * r);
  });
  return tube(parent, pts, mat, width, true);
}
function setDraw(mesh: Mesh, f: number) {
  const count = mesh.geometry.index?.count ?? 0;
  mesh.geometry.setDrawRange(0, Math.floor(count * clamp(f) / 6) * 6);
}

const section = document.querySelector<HTMLElement>('[data-areas]');
const host = section?.querySelector<HTMLElement>('[data-areas-stage]');
const tagsHost = section?.querySelector<HTMLElement>('[data-areas-tags]');
const buttons = section ? [...section.querySelectorAll<HTMLButtonElement>('[data-area]')] : [];
if (section && host && tagsHost && buttons.length) start(section, host, tagsHost, buttons);

function start(section: HTMLElement, host: HTMLElement, tagsHost: HTMLElement, buttons: HTMLButtonElement[]) {
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch { section.dataset.ready = 'false'; return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.prepend(renderer.domElement);
  section.dataset.ready = 'true';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const world = new Scene();
  const pivot = new Group();
  const map = new Group();
  map.position.set(-CX, 0, -CZ);
  pivot.add(map);
  world.add(pivot);

  const base = new Color(0x7896b7), hot = new Color(0xf4cd75);
  const mk = (c: Color = base) => new MeshBasicMaterial({ color: c.clone(), transparent: true, opacity: 0, toneMapped: false });

  const ids = buttons.map((b) => b.dataset.area!);
  const pts = ids.map((id) => { const [x, z] = POS[id] ?? [0, 0]; return V(x, 0, z); });
  const n = ids.length;

  // Faint ground grid and the main road.
  const gridMat = new LineBasicMaterial({ color: 0x7896b7, transparent: true, opacity: 0 });
  const gp: Vector3[] = [];
  for (let x = -4.8; x <= 5.4; x += 1.2) gp.push(V(x, 0, -2.6), V(x, 0, 2.4));
  for (let z = -2.6; z <= 2.4; z += 1.2) gp.push(V(-4.8, 0, z), V(5.4, 0, z));
  map.add(new LineSegments(new BufferGeometry().setFromPoints(gp), gridMat));
  const spineMat = mk();
  const spinePts = SPINE.map((id) => { const [x, z] = POS[id]; return V(x, .02, z); });
  const spine = tube(map, spinePts, spineMat, .01);

  // Arcs from the hub (the first area) to every other one.
  const arc = (a: Vector3, b: Vector3) => {
    const m = a.clone().lerp(b, .5);
    m.y = .25 + a.distanceTo(b) * .14;
    return [a.clone().setY(.03), m, b.clone().setY(.03)];
  };
  const connMats = pts.map(() => mk());
  const conns = pts.map((p, i) => (i === 0 ? null : tube(map, arc(pts[0], p), connMats[i], .009)));

  // Pins: a ring on the ground, a stem and a dot.
  const nodes = pts.map((p, i) => {
    const g = new Group();
    g.position.copy(p);
    map.add(g);
    const k = i === 0 ? 1.45 : 1;
    const ringM = mk(), stemM = mk(), dotM = mk();
    const ring = circle(g, .16 * k, .01, ringM, .008);
    const stem = tube(g, [V(0, 0, 0), V(0, .3 * k, 0), V(0, .6 * k, 0)], stemM, .008);
    const dot = new Mesh(new SphereGeometry(.065 * k, 16, 12), dotM);
    dot.position.y = .6 * k;
    g.add(dot);
    return { g, k, ringM, stemM, dotM, ring, stem };
  });

  // One ripple that follows the active pin.
  const rippleM = mk(hot);
  const ripple = new Group();
  circle(ripple, .5, 0, rippleM, .012);
  map.add(ripple);

  // Labels follow the pins (HTML, so the text stays crisp).
  const tags = buttons.map((b) => {
    const s = document.createElement('span');
    s.className = 'areas-tag';
    s.textContent = b.textContent!.trim();
    tagsHost.appendChild(s);
    return s;
  });

  const camera = new PerspectiveCamera(32, 1, .1, 100);
  const dir = V(0, .58, .81).normalize();
  const look = V(0, .2, 0);
  let dist = 11, W = 1, H = 1;
  const resize = () => {
    W = Math.max(1, host.clientWidth); H = Math.max(1, host.clientHeight);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    dist = Math.max(8, 9.2 / (Math.tan(camera.fov * Math.PI / 360) * 2 * camera.aspect));
    camera.updateProjectionMatrix();
    kick();
  };

  const act = new Array(n).fill(0);
  let active = 0, idleUntil = 0, cycle = 0;
  let reveal = reduced ? 1 : 0, visible = false, raf = 0, last = 0, t = 0, px = 0, pxs = 0;
  const v = new Vector3();

  const setActive = (i: number, auto: boolean) => {
    active = i;
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    if (!auto) idleUntil = performance.now() + 5000;
    cycle = 0;
    kick();
  };
  buttons.forEach((b, i) => {
    const on = () => setActive(i, false);
    b.addEventListener('mouseenter', on);
    b.addEventListener('focus', on);
    b.addEventListener('click', on);
  });
  host.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    px = (e.clientX - r.left) / r.width - .5;
  }, { passive: true });

  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(.05, (now - last) / 1000) : .016;
    last = now;
    t += dt;
    if (!reduced) {
      if (reveal < 1) reveal = Math.min(1, reveal + dt / 2.8);
      if (now > idleUntil) { cycle += dt; if (cycle > 2.4) setActive((active + 1) % n, true); }
    }
    const r = reveal;
    gridMat.opacity = .12 * smooth(r / .3);
    spineMat.opacity = .3 * smooth((r - .1) / .4);
    setDraw(spine, smooth((r - .1) / .5));

    nodes.forEach((node, i) => {
      act[i] = reduced ? (i === active ? 1 : 0) : act[i] + ((i === active ? 1 : 0) - act[i]) * (1 - Math.exp(-dt * 8));
      const a = act[i];
      const s = smooth((r - .15 - i * .07) / .22);
      node.g.visible = s > 0;
      node.g.scale.setScalar(Math.max(.001, s) * (1 + .28 * a));
      for (const m of [node.ringM, node.stemM, node.dotM]) {
        m.color.copy(base).lerp(hot, a);
        m.opacity = (.55 + .4 * a) * s;
      }
      const c = conns[i];
      if (c) {
        const f = smooth((r - .2 - i * .07) / .3);
        setDraw(c, f);
        connMats[i].color.copy(base).lerp(hot, a);
        connMats[i].opacity = (.35 + .6 * a) * (f > 0 ? 1 : 0);
      }
      tags[i].dataset.on = String(s > .6);
      tags[i].dataset.active = String(i === active);
    });

    // Ripple on the active pin.
    const ph = (t * .5) % 1;
    ripple.visible = !reduced && r >= 1;
    ripple.position.copy(pts[active]).setY(.012);
    ripple.scale.setScalar(.4 + ph * 2);
    rippleM.opacity = (1 - ph) * .6;

    // Camera: gentle sway, pointer parallax, a slight lean toward the active area.
    pxs += (px - pxs) * (1 - Math.exp(-dt * 4));
    pivot.rotation.y = (reduced ? 0 : Math.sin(t * .25) * .16 + pxs * .18) - .12;
    look.x += ((pts[active].x - CX) * .2 - look.x) * (1 - Math.exp(-dt * 3));
    camera.position.copy(look).addScaledVector(dir, dist);
    camera.lookAt(look);
    world.updateMatrixWorld();

    nodes.forEach((node, i) => {
      node.g.localToWorld(v.set(0, node.k * .6 + .16, 0)).project(camera);
      tags[i].style.transform = `translate3d(${((v.x * .5 + .5) * W).toFixed(1)}px,${((-v.y * .5 + .5) * H).toFixed(1)}px,0) translate(-50%,-100%)`;
    });
    renderer.render(world, camera);
    if (!reduced && visible && !document.hidden) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  function kick() { if (!raf && (reduced || visible) && !document.hidden) raf = requestAnimationFrame(frame); }

  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }, { rootMargin: '80px' });
  io.observe(section);
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  document.addEventListener('visibilitychange', kick);
  resize();
  if (reduced) kick();

  addEventListener('pagehide', () => {
    io.disconnect(); ro.disconnect();
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', kick);
    renderer.dispose();
  }, { once: true });
}