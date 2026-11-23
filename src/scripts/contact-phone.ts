// A line-drawn smartphone, built in Three.js to sit with About us's gold set-out lines.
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

// A rounded rectangle outline in the XY plane, centred on (cx, cy).
function rimXY(parent: Group, w: number, h: number, r: number, z: number, material = ink, width = .014, cx = 0, cy = 0) {
  return line(parent, round2(w, h, r).map(([x, y]) => V(cx + x, cy + y, z)), material, width, true);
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
  phone.position.y = .95;
  phone.rotation.y = .12;
  world.add(phone);

  // The handset itself: an upright body, centred on the group origin.
  const device = new Group();
  phone.add(device);

  const W = 1.62, H = 3.3, D = .18, R = .27;
  const drawn: Mesh[] = []; // everything that draws on as the visitor scrolls in
  const keep = (m: Mesh) => { drawn.push(m); return m; };

  // Write depth only: the rear outline disappears behind the front while the navy stays visible.
  const bodyShape = new Shape();
  const bodyPath = round2(W, H, R);
  bodyShape.moveTo(...bodyPath[0]);
  for (const p of bodyPath.slice(1)) bodyShape.lineTo(...p);
  bodyShape.closePath();
  const mask = new Mesh(new ShapeGeometry(bodyShape), new MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: DoubleSide }));
  device.add(mask);

  // Body: front and back outlines joined at the corners, plus the side keys.
  keep(rimXY(device, W, H, R, D / 2, ink, .022));
  keep(rimXY(device, W, H, R, -D / 2, faint, .012));
  const cx = W / 2 - R * .293, cy = H / 2 - R * .293; // a point on each rounded corner
  for (const sx of [-1, 1]) for (const sy of [-1, 1])
    keep(line(device, [V(sx * cx, sy * cy, D / 2), V(sx * cx, sy * cy, -D / 2)], faint, .01));
  keep(line(device, [V(W / 2 + .015, .35, 0), V(W / 2 + .015, .85, 0)], ink, .016));      // power
  keep(line(device, [V(-W / 2 - .015, .75, 0), V(-W / 2 - .015, 1.0, 0)], faint, .014));   // volume
  keep(line(device, [V(-W / 2 - .015, .35, 0), V(-W / 2 - .015, .6, 0)], faint, .014));

  // Screen: an incoming call, drawn as open outlines.
  const face = new Group();
  face.position.z = D / 2 + .006;
  device.add(face);
  keep(rimXY(face, W - .16, H - .16, .19, 0, faint, .01));
  keep(rimXY(face, .52, .11, .055, 0, ink, .014, 0, H / 2 - .22)); // camera pill

  // Caller avatar with ripples that pulse while it rings.
  const ripples = new Group();
  ripples.position.set(0, .55, 0);
  face.add(ripples);
  keep(circleXY(ripples, 0, 0, .48, 0, faint, .008));
  keep(circleXY(ripples, 0, 0, .66, 0, faint, .006));
  keep(circleXY(face, 0, .55, .3, 0, gold, .018));
  keep(circleXY(face, 0, .55, .22, 0, faint, .01));
  keep(circleXY(face, 0, .62, .085, 0, ink, .014));
  keep(line(face, [V(-.17, .4, 0), V(-.11, .47, 0), V(0, .5, 0), V(.11, .47, 0), V(.17, .4, 0)], ink, .014));

  // Caller name and status lines.
  keep(line(face, [V(-.4, -.1, 0), V(.4, -.1, 0)], ink, .02));
  keep(line(face, [V(-.26, -.28, 0), V(.26, -.28, 0)], faint, .012));

  // Decline (left) and answer (right).
  keep(circleXY(face, -.42, -1.05, .2, 0, faint, .012));
  keep(line(face, [V(-.5, -.97, 0), V(-.34, -1.13, 0)], ink, .014));
  keep(line(face, [V(-.34, -.97, 0), V(-.5, -1.13, 0)], ink, .014));
  keep(circleXY(face, .42, -1.05, .2, 0, gold, .018));
  keep(line(face, [V(.34, -.96, 0), V(.35, -1.04, 0), V(.43, -1.12, 0), V(.51, -1.13, 0)], gold, .02));
  keep(line(face, [V(-.3, -1.43, 0), V(.3, -1.43, 0)], ink, .014)); // home bar

  // The envelope the phone turns into: own materials so the two can fade independently.
  const eInk = new MeshBasicMaterial({ color: 0xd7d4c9, transparent: true, opacity: 0, toneMapped: false });
  const eGold = new MeshBasicMaterial({ color: 0xf4cd75, transparent: true, opacity: 0, toneMapped: false });
  const eFaint = new MeshBasicMaterial({ color: 0x7896b7, transparent: true, opacity: 0, toneMapped: false });
  const envelope3 = new Group();
  envelope3.position.set(0, .95, .3);
  envelope3.rotation.x = -.35;
  envelope3.visible = false;
  world.add(envelope3);
  const envShape = new Shape();
  const envPath = round2(3.5, 2.3, .12);
  envShape.moveTo(...envPath[0]);
  for (const q of envPath.slice(1)) envShape.lineTo(...q);
  envShape.closePath();
  // Depth only, so the letter and the open flap vanish behind the front of the envelope.
  const envMask = new Mesh(new ShapeGeometry(envShape), new MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: DoubleSide }));
  envMask.position.z = -.005;
  envelope3.add(envMask);
  const letter = new Group();
  letter.position.z = -.04;
  envelope3.add(letter);
  const letterLines = [
    rimLine(letter, round2(3.1, 2.0, .06).map(([x, y]) => V(x, y, 0)), eFaint, .012, true),
    ...[.62, .36, .1].map((y, i) => line(letter, [V(-1.15, y, .01), V(i === 2 ? .3 : 1.15, y, .01)], eGold, .014)),
  ];
  const envLines = [
    rimLine(envelope3, envPath.map(([x, y]) => V(x, y, 0)), eInk, .022, true),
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
    camera.position.set(w < 540 ? 2.2 : 2.6, w < 540 ? 1.5 : 1.7, w < 540 ? 9.8 : 9.4);
    camera.lookAt(0, .8, 0);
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
    // The phone is drawn line by line as the visitor moves into the hero.
    for (let i = 0; i < drawn.length; i++) {
      const geometry = drawn[i].geometry;
      const count = geometry.index?.count ?? 0;
      const fraction = smooth((p + .16 - i / drawn.length * .2) / .065);
      geometry.setDrawRange(0, Math.floor(count * fraction / 6) * 6);
    }
    // Beat 1 (call): the phone buzzes and the ripples pulse. Beat 2 (write): it tilts back, fades and an
    // envelope is drawn in its place, then opens. Beat 3 (visit): both are a faint drawing behind the address.
    const beat = clamp((p - .04) / .22);
    const envelope = Math.sin(beat * Math.PI) ** 1.4;
    const ring = Math.sin(beat * Math.PI * 8) * envelope;
    const lift = smooth((p - .24) / .1);
    const gone = smooth((p - .27) / .1);
    const away = smooth((p - .6) / .12);
    device.rotation.z = ring * .05;
    device.position.x = ring * .035;
    device.position.y = Math.abs(ring) * .02 + lift * .45;
    device.rotation.x = -lift * .35;
    ripples.scale.setScalar(1 + Math.abs(ring) * .14 + envelope * .08);
    phone.rotation.y = .12 + p * .45;
    phone.visible = gone < 1;
    ink.opacity = .92 * (1 - gone); gold.opacity = .9 * (1 - gone); faint.opacity = .46 * (1 - gone);
    // The envelope draws on as the phone goes, then the flap lifts and the letter rises.
    const draw2 = smooth((p - .31) / .1);
    envelope3.visible = draw2 > 0;
    envAll.forEach((m, i) => {
      const count = m.geometry.index?.count ?? 0;
      const f = smooth((draw2 * 1.25 - i / envAll.length * .25));
      m.geometry.setDrawRange(0, Math.floor(count * f / 6) * 6);
    });
    const fade = 1 - away;
    eInk.opacity = .92 * fade; eGold.opacity = .9 * fade; eFaint.opacity = .5 * fade;
    hinge.rotation.x = smooth((p - .42) / .12) * 2.7;
    letter.position.y = smooth((p - .48) / .12) * 1.55;
    envelope3.rotation.y = .3 - p * .35;
    hero.style.setProperty('--phone-visible', '1');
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
  // The hero track changes the document height; let the Find us ScrollTrigger remeasure it.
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