// A line-drawn rotary phone, built in Three.js to sit with About us's gold set-out lines.
// Its drawing, ringing and departure follow the contact hero's scroll progress.
import {
  CatmullRomCurve3, DoubleSide, Group, Mesh, MeshBasicMaterial, PerspectiveCamera,
  Scene, Shape, ShapeGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three';

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const ink = new MeshBasicMaterial({ color: 0xd7d4c9, transparent: true, opacity: .92, toneMapped: false });
const gold = new MeshBasicMaterial({ color: 0xf4cd75, transparent: true, opacity: .9, toneMapped: false });
const faint = new MeshBasicMaterial({ color: 0x7896b7, transparent: true, opacity: .46, toneMapped: false });

function line(parent: Group, points: Vector3[], material = ink, width = .014, closed = false) {
  const curve = new CatmullRomCurve3(points, closed, 'centripetal');
  const mesh = new Mesh(new TubeGeometry(curve, Math.max(32, points.length * 5), width, 6, closed), material);
  parent.add(mesh);
  return mesh;
}

function rimLine(parent: Group, points: Vector3[], material: MeshBasicMaterial, width: number, closed: boolean) {
  return line(parent, points, material, width, closed);
}

function round2(w: number, h: number, r: number, steps = 6) {
  const pts: [number, number][] = [];
  const corners: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90],
    [-w / 2 + r, -h / 2 + r, 180], [w / 2 - r, -h / 2 + r, 270],
  ];
  for (const [cx, cy, start] of corners) for (let i = 0; i <= steps; i++) {
    const a = (start + i * 90 / steps) * Math.PI / 180;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

function rimXZ(parent: Group, w: number, d: number, r: number, y: number, material = ink, width = .014) {
  line(parent, round2(w, d, r).map(([x, z]) => V(x, y, z)), material, width, true);
}

function rimXY(parent: Group, w: number, h: number, r: number, z: number, material = ink, width = .014) {
  line(parent, round2(w, h, r).map(([x, y]) => V(x, y, z)), material, width, true);
}

function circleXY(parent: Group, x: number, y: number, r: number, z: number, material = gold, width = .012) {
  const pts = Array.from({ length: 48 }, (_, i) => {
    const a = i * Math.PI * 2 / 48;
    return V(x + Math.cos(a) * r, y + Math.sin(a) * r, z);
  });
  return line(parent, pts, material, width, true);
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => { n = clamp(n); return n * n * (3 - 2 * n); };
const hero = document.querySelector<HTMLElement>('[data-contact-hero]');
const host = hero?.querySelector<HTMLElement>('[data-contact-phone]');
if (hero && host) start(hero, host);

function ovalXZ(parent: Group, x: number, y: number, z: number, rx: number, rz: number, material = ink) {
  const pts = Array.from({ length: 40 }, (_, i) => {
    const a = i * Math.PI * 2 / 40;
    return V(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz);
  });
  line(parent, pts, material, .013, true);
}

function start(hero: HTMLElement, host: HTMLElement) {
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);

  const world = new Scene();
  const phone = new Group();
  phone.rotation.y = -.2;
  world.add(phone);

  // Double outline and corner uprights give the desk base depth without a solid face.
  rimXZ(phone, 3.96, 3.06, .3, .12, faint);
  rimXZ(phone, 3.8, 2.9, .29, .62, ink, .018);
  for (const x of [-1.67, 1.67]) for (const z of [-1.17, 1.17])
    line(phone, [V(x * 1.055, .12, z * 1.09), V(x, .62, z)], faint, .01);

  // A tilted drawing surface, including the narrow lip and the rotary dial.
  const face = new Group();
  face.rotation.x = -1.13;
  face.position.set(0, .8, .25);
  phone.add(face);
  // Write depth only: rear drafting lines disappear behind the face while the navy stays visible.
  const path = round2(3.5, 2.36, .23);
  const shape = new Shape();
  shape.moveTo(...path[0]);
  for (const p of path.slice(1)) shape.lineTo(...p);
  shape.closePath();
  const mask = new Mesh(new ShapeGeometry(shape), new MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: DoubleSide }));
  mask.position.z = -.012;
  face.add(mask);
  rimXY(face, 3.5, 2.36, .23, 0, ink, .021);
  rimXY(face, 3.24, 2.1, .18, .012, faint, .01);
  circleXY(face, 0, -.015, 1.015, .025, gold, .018);
  const dialLines = [
    circleXY(face, 0, -.015, .88, .028, faint, .01),
    circleXY(face, 0, -.015, .27, .045, gold, .018),
    circleXY(face, 0, -.015, .2, .047, faint, .01),
  ];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * .5 - i * Math.PI * 2 / 10;
    const x = Math.cos(a) * .68, y = Math.sin(a) * .68 - .015;
    dialLines.push(circleXY(face, x, y, .14, .04, ink, .014));
    dialLines.push(circleXY(face, x, y, .095, .041, gold, .008));
  }
  dialLines.push(line(face, [V(.8, -.88, .03), V(.95, -.76, .08), V(1.02, -.59, .12)], gold, .025));

  // Cradle posts and the familiar arched receiver, all open outlines.
  for (const x of [-1.35, 1.35]) {
    line(phone, [V(x, .62, -1.18), V(x, 1.23, -1.18)], faint, .018);
    line(phone, [V(x - .13, 1.24, -1.18), V(x + .13, 1.24, -1.18)], gold, .018);
  }
  const handset = new Group();
  handset.position.set(0, 1.63, -1.25);
  phone.add(handset);
  for (const z of [-.16, .16]) {
    line(handset, [
      V(-1.42, -.08, z), V(-1.04, .06, z), V(-.45, .15, z),
      V(.45, .15, z), V(1.04, .06, z), V(1.42, -.08, z),
    ], ink, .021);
  }
  for (const x of [-1.42, 1.42]) {
    ovalXZ(handset, x, -.19, 0, .22, .17, gold);
    ovalXZ(handset, x, -.46, 0, .36, .25, ink);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      line(handset, [V(x + sx * .14, -.16, sz * .12), V(x + sx * .29, -.44, sz * .2)], ink, .013);
    for (const z of [-.08, 0, .08])
      line(handset, [V(x - .1, -.47, z), V(x + .1, -.47, z)], faint, .007);
  }

  // One continuous coiled cord falls from the left end to the side of the base.
  const cord: Vector3[] = [V(-1.43, 1.37, -1.25), V(-2.18, 1.16, -1.42)];
  for (let i = 0; i <= 150; i++) {
    const t = i / 150, a = t * Math.PI * 2 * 11;
    cord.push(V(-2.26 - .15 * t + .11 * Math.cos(a), .94 - .36 * Math.sin(Math.PI * t) + .1 * Math.sin(a), -1.4 + 1.0 * t));
  }
  cord.push(V(-2.19, .38, -.25), V(-1.91, .31, -.1));
  line(phone, cord, gold, .012);

  // The envelope the phone turns into: own materials so the two can fade independently.
  const eInk = new MeshBasicMaterial({ color: 0xd7d4c9, transparent: true, opacity: 0, toneMapped: false });
  const eGold = new MeshBasicMaterial({ color: 0xf4cd75, transparent: true, opacity: 0, toneMapped: false });
  const eFaint = new MeshBasicMaterial({ color: 0x7896b7, transparent: true, opacity: 0, toneMapped: false });
  const envelope3 = new Group();
  envelope3.position.set(0, .95, .3);
  envelope3.rotation.x = -.35;
  envelope3.visible = false;
  world.add(envelope3);
  const bodyShape = new Shape();
  const bodyPath = round2(3.5, 2.3, .12);
  bodyShape.moveTo(...bodyPath[0]);
  for (const q of bodyPath.slice(1)) bodyShape.lineTo(...q);
  bodyShape.closePath();
  // Depth only, so the letter and the open flap vanish behind the front of the envelope.
  const bodyMask = new Mesh(new ShapeGeometry(bodyShape), new MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: DoubleSide }));
  bodyMask.position.z = -.005;
  envelope3.add(bodyMask);
  const letter = new Group();
  letter.position.z = -.04;
  envelope3.add(letter);
  const letterLines = [
    rimLine(letter, round2(3.1, 2.0, .06).map(([x, y]) => V(x, y, 0)), eFaint, .012, true),
    ...[.62, .36, .1].map((y, i) => line(letter, [V(-1.15, y, .01), V(i === 2 ? .3 : 1.15, y, .01)], eGold, .014)),
  ];
  const envLines = [
    rimLine(envelope3, bodyPath.map(([x, y]) => V(x, y, 0)), eInk, .022, true),
    line(envelope3, [V(-1.74, -1.14, 0), V(-.02, .08, 0)], eFaint, .012),
    line(envelope3, [V(1.74, -1.14, 0), V(.02, .08, 0)], eFaint, .012),
  ];
  const hinge = new Group();
  hinge.position.set(0, 1.15, .012);
  envelope3.add(hinge);
  envLines.push(
    line(hinge, [V(-1.74, 0, 0), V(0, -1.22, 0), V(1.74, 0, 0)], eInk, .022),
    circleXY(hinge, 0, -.98, .22, .02, eGold, .016),
    circleXY(hinge, 0, -.98, .13, .02, eFaint, .01),
  );
  const envAll = [...envLines, ...letterLines];

  const camera = new PerspectiveCamera(31, 1, .1, 100);
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 540 ? 37 : 31;
    camera.position.set(w < 540 ? 4.6 : 5.3, w < 540 ? 4.1 : 4.5, w < 540 ? 8.4 : 8.8);
    camera.lookAt(0, .55, 0);
    camera.updateProjectionMatrix();
    renderer.render(world, camera);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('tier') === 'static';
  hero.dataset.phoneReady = reduced ? 'still' : 'true';
  if (reduced) return;

  hero.dataset.scrollScene = 'true';
  const beats = [...hero.querySelectorAll<HTMLElement>('[data-contact-beat]')];
  const progress = () => {
    const travel = Math.max(1, hero.offsetHeight - innerHeight);
    return clamp(-hero.getBoundingClientRect().top / travel);
  };
  const draw = (p: number) => {
    // The dial is built hole by hole as the visitor moves into the hero.
    for (let i = 0; i < dialLines.length; i++) {
      const geometry = dialLines[i].geometry;
      const count = geometry.index?.count ?? 0;
      const fraction = smooth((p + .16 - i / dialLines.length * .2) / .065);
      geometry.setDrawRange(0, Math.floor(count * fraction / 6) * 6);
    }
    // Beat 1 (call): the receiver rings. Beat 2 (write): the receiver lifts, the phone fades and an
    // envelope is drawn in its place, then opens. Beat 3 (visit): both are a faint drawing behind the address.
    const beat = clamp((p - .04) / .22);
    const envelope = Math.sin(beat * Math.PI) ** 1.4;
    const ring = Math.sin(beat * Math.PI * 8) * envelope;
    const lift = smooth((p - .24) / .1);
    const gone = smooth((p - .27) / .1);
    const away = smooth((p - .6) / .12);
    handset.rotation.z = ring * .09 + lift * .35;
    handset.position.x = ring * .045 + lift * .3;
    handset.position.y = 1.63 + envelope * .12 + Math.abs(ring) * .025 + lift * .7;
    phone.rotation.z = ring * .008;
    phone.rotation.y = -.2 + p * .5;
    phone.visible = gone < 1;
    ink.opacity = .92 * (1 - gone); gold.opacity = .9 * (1 - gone); faint.opacity = .46 * (1 - gone);
    // The envelope draws on as the phone goes, then the flap lifts and the letter rises.
    const draw2 = smooth((p - .31) / .1);
    envelope3.visible = draw2 > 0;
    envAll.forEach((m, i) => {
      const count = m.geometry.index?.count ?? 0;
      const f = smooth((draw2 * 1.25 - i / envAll.length * .25) );
      m.geometry.setDrawRange(0, Math.floor(count * f / 6) * 6);
    });
    const fade = 1 - away;
    eInk.opacity = .92 * fade; eGold.opacity = .9 * fade; eFaint.opacity = .5 * fade;
    hinge.rotation.x = smooth((p - .42) / .12) * 2.7;
    letter.position.y = smooth((p - .48) / .12) * 1.55;
    envelope3.rotation.y = .3 - p * .35;
    const map = smooth((p - .62) / .14);
    hero.style.setProperty('--map', map.toFixed(3));
    hero.style.setProperty('--map-zoom', ((1 - map) * .25).toFixed(3));
    const visibility = 1;
    hero.style.setProperty('--phone-visible', visibility.toFixed(3));
    hero.style.setProperty('--phone-ring', (envelope * .5 * (1 - gone)).toFixed(3));
    hero.style.setProperty('--phone-ring-scale', (0.9 + beat * .22).toFixed(3));
    hero.style.setProperty('--phone-progress', p.toFixed(3));
    // Copy beats: each is fully shown for a stretch, with a gap between so two never overlap.
    const spans = [[-1, -1, .22, .28], [.3, .36, .56, .62], [.64, .7, 2, 3]];
    beats.forEach((el, i) => {
      const [a0, a1, b0, b1] = spans[i];
      const inn = smooth((p - a0) / (a1 - a0)), out = smooth((p - b0) / (b1 - b0));
      const o = inn * (1 - out);
      el.style.setProperty('--o', o.toFixed(3));
      el.style.setProperty('--y', `${((1 - inn) * 26 - out * 26).toFixed(1)}px`);
      el.inert = o < .5;
    });
    renderer.render(world, camera);
  };

  let target = progress(), shown = target, raf = 0, previous = 0;
  const tick = (now: number) => {
    raf = 0;
    const dt = previous ? Math.min(.08, (now - previous) / 1000) : .016;
    previous = now;
    shown += (target - shown) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - shown) < .0003) shown = target;
    draw(shown);
    if (shown !== target && !document.hidden) raf = requestAnimationFrame(tick);
    else previous = 0;
  };
  const run = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(tick); };
  const onScroll = () => { target = progress(); run(); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  document.addEventListener('visibilitychange', onScroll);
  draw(shown);
  // The new hero track changes the document height; let the map's ScrollTrigger remeasure it.
  requestAnimationFrame(() => dispatchEvent(new Event('resize')));
  addEventListener('pagehide', () => {
    ro.disconnect();
    cancelAnimationFrame(raf);
    removeEventListener('scroll', onScroll);
    removeEventListener('resize', onScroll);
    document.removeEventListener('visibilitychange', onScroll);
    renderer.dispose();
  }, { once: true });
}
