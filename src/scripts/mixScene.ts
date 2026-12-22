/** Gold line drawing (three.js) of a grade's mix: a pie with one slice per material. */
import * as THREE from 'three';

export type Material = 'cement' | 'stoneDust' | 'sand';

/** Must match the order of the numbers passed to show(). */
const MATERIALS: readonly Material[] = ['cement', 'stoneDust', 'sand'];

const RADIUS = 2.4;
const DEPTH = 0.6;

/** size: grain radius. spacing: minimum distance between grain centres. */
const GRAIN: Record<Material, { size: number; spacing: number }> = {
  cement: { size: 0.016, spacing: 0.15 }, // fine powder, tightly packed
  stoneDust: { size: 0.065, spacing: 0.33 }, // coarse, angular chips
  sand: { size: 0.036, spacing: 0.23 }, // medium, rounded grains
};

/** Seeded random, so a mix looks the same every time it is shown. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random, non-overlapping points that stay inside a pie slice. */
function scatter(from: number, angle: number, size: number, spacing: number, rand: () => number) {
  const points: [number, number][] = [];
  const target = Math.floor((0.72 * angle * RADIUS * RADIUS) / 2 / (spacing * spacing));
  const margin = size + 0.025;
  for (let tries = 0; points.length < target && tries < target * 30; tries++) {
    const r = Math.sqrt(rand()) * (RADIUS - margin);
    const a = rand() * angle;
    // keep clear of the two straight sides
    const toSide = Math.min(a, angle - a);
    if (r * Math.sin(Math.min(toSide, Math.PI / 2)) < margin) continue;
    const x = Math.cos(from + a) * r, y = Math.sin(from + a) * r;
    if (points.some(([px, py]) => (px - x) ** 2 + (py - y) ** 2 < spacing * spacing)) continue;
    points.push([x, y]);
  }
  return points;
}

/**
 * All grains of one slice, merged into one mesh (plus one set of outlines).
 * Grains are stored one after another, so they can be revealed with setDrawRange.
 */
function buildGrains(material: Material, points: [number, number][], gold: THREE.Color, rand: () => number) {
  const faces: number[] = [], faceColors: number[] = [], lines: number[] = [];
  const { size } = GRAIN[material];
  const z = DEPTH + 0.012;
  type P = [number, number, number];

  const face = (a: P, b: P, c: P, shade: number) => {
    faces.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) faceColors.push(gold.r * shade, gold.g * shade, gold.b * shade);
  };

  for (const [x, y] of points) {
    const turn = rand() * Math.PI * 2;
    const scale = size * (0.75 + rand() * 0.35);
    const sides = material === 'stoneDust' ? 3 + Math.floor(rand() * 3) : material === 'sand' ? 10 : 6;
    const squash = material === 'sand' ? 0.68 + rand() * 0.2 : 1;

    const rim: P[] = Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      // stone chips have uneven corners; sand and cement stay smooth
      const jag = material === 'stoneDust' ? 0.6 + rand() * 0.55 : 1;
      const u = Math.cos(a) * scale * jag, v = Math.sin(a) * scale * jag * squash;
      return [x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn), z];
    });

    // stone chips get a raised, off-centre peak, which gives them facets
    const peak: P = material === 'stoneDust'
      ? [x + (rand() - 0.5) * scale * 0.6, y + (rand() - 0.5) * scale * 0.6, z + scale * 0.9]
      : [x, y, z];

    rim.forEach((a, k) => {
      const b = rim[(k + 1) % sides];
      face(peak, a, b, material === 'stoneDust' ? 0.12 + rand() * 0.5 : material === 'sand' ? 0.55 : 1);
      if (material === 'stoneDust') lines.push(...a, ...b, ...peak, ...a);
      if (material === 'sand') lines.push(...a, ...b);
    });
  }

  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(faces, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(faceColors, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide,
  }));
  const outline = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)),
    new THREE.LineBasicMaterial({ color: gold, transparent: true, opacity: 0.3, depthWrite: false }));

  const count = points.length;
  const reveal = (progress: number) => {
    const shown = Math.floor(progress * count);
    geometry.setDrawRange(0, count ? (faces.length / 3 / count) * shown : 0);
    // chips have different side counts, so this is close rather than exact per grain
    outline.geometry.setDrawRange(0, 2 * Math.floor((lines.length / 6) * progress));
  };
  reveal(0);
  return { mesh, outline, reveal };
}

/**
 * A small round sample of one material's grains, for the key.
 * Usage: keyItem.prepend(grainSwatch('sand', '#f4cd75'));
 */
export function grainSwatch(material: Material, color: string, px = 32) {
  const canvas = document.createElement('canvas');
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = canvas.height = px * ratio;
  canvas.style.width = canvas.style.height = `${px}px`;
  canvas.setAttribute('aria-hidden', 'true'); // the key's text already names the material
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(ratio, ratio);

  const mid = px / 2;
  ctx.beginPath();
  ctx.arc(mid, mid, mid - 0.5, 0, Math.PI * 2);
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.globalAlpha = 0.14;
  ctx.fill();
  ctx.globalAlpha = 0.6;
  ctx.stroke();
  ctx.clip();
  ctx.globalAlpha = 0.9;

  // [grain radius, grid step] as fractions of the swatch width
  const [size, step] = { cement: [0.035, 0.14], stoneDust: [0.13, 0.31], sand: [0.08, 0.22] }[material];
  const rand = random(7);
  for (let gy = step / 2; gy < 1; gy += step) {
    for (let gx = step / 2; gx < 1; gx += step) {
      const x = (gx + (rand() - 0.5) * step * 0.4) * px;
      const y = (gy + (rand() - 0.5) * step * 0.4) * px;
      const turn = rand() * Math.PI * 2, radius = size * px * (0.75 + rand() * 0.35);
      ctx.beginPath();
      if (material === 'stoneDust') {
        const sides = 3 + Math.floor(rand() * 3);
        for (let k = 0; k < sides; k++) {
          const a = turn + (k / sides) * Math.PI * 2, jag = radius * (0.7 + rand() * 0.5);
          ctx.lineTo(x + Math.cos(a) * jag, y + Math.sin(a) * jag);
        }
        ctx.closePath();
      } else {
        ctx.ellipse(x, y, radius, radius * (material === 'sand' ? 0.72 : 1), turn, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
  return canvas;
}

/** A percentage tag that always faces the viewer. */
function buildLabel(text: string, color: string, font: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = `600 60px ${font}`;
  const width = Math.min(ctx.measureText(text).width + 48, 252);
  // dark backing keeps the number readable over the grains
  ctx.fillStyle = 'rgba(12, 10, 6, 0.82)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(128 - width / 2, 22, width, 84, 42);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 67);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, depthTest: false }));
  label.scale.set(1.3, 0.65, 1);
  label.renderOrder = 3;
  return label;
}

export function createMixScene(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const group = new THREE.Group();
  scene.add(group);
  const gold = new THREE.Color(getComputedStyle(host).getPropertyValue('--gold').trim() || '#f4cd75');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  type Slab = {
    edges: Float32Array; line: THREE.LineSegments; fill: THREE.Mesh;
    grains: ReturnType<typeof buildGrains>; label: THREE.Sprite; dx: number; dy: number;
  };
  let slabs: Slab[] = [], frame = 0, started = 0;

  function set(mix: readonly number[]) {
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.SpriteMaterial | undefined)?.map?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    group.clear();
    let from = Math.PI / 2;
    slabs = mix.map((share, i) => {
      const start = from, angle = (share / 100) * Math.PI * 2, mid = start + angle / 2;
      const shape = new THREE.Shape().moveTo(0, 0).absarc(0, 0, RADIUS, start, start + angle, false).lineTo(0, 0);
      from += angle;
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false, curveSegments: 48 });
      const edgeGeometry = new THREE.EdgesGeometry(geometry, 30);
      const edges = new Float32Array(edgeGeometry.getAttribute('position').array);
      edgeGeometry.dispose();
      const line = new THREE.LineSegments(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(edges.slice(), 3)),
        new THREE.LineBasicMaterial({ color: gold }));
      const fill = new THREE.Mesh(geometry,
        new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0, depthWrite: false }));

      const material = MATERIALS[i % MATERIALS.length];
      const rand = random(i + 1);
      const { size, spacing } = GRAIN[material];
      const grains = buildGrains(material, scatter(start, angle, size, spacing, rand), gold, rand);
      fill.renderOrder = 0;
      grains.mesh.renderOrder = 1;
      grains.outline.renderOrder = 2;

      const label = buildLabel(`${Math.round(share * 10) / 10}%`, `#${gold.getHexString()}`,
        getComputedStyle(host).fontFamily || 'sans-serif');
      // thin slices get their number just outside the rim, where there is room
      const at = RADIUS * (share < 8 ? 1.2 : 0.62);
      label.position.set(Math.cos(mid) * at, Math.sin(mid) * at, DEPTH + 0.2);

      const slice = new THREE.Group();
      slice.add(line, fill, grains.mesh, grains.outline, label);
      group.add(slice);
      return { edges, line, fill, grains, label, dx: Math.cos(mid), dy: Math.sin(mid) };
    });
    started = performance.now();
  }

  function tick(now: number) {
    const t = reduced ? 10 : (now - started) / 1000;
    slabs.forEach(({ edges, line, fill, grains, label, dx, dy }, i) => {
      const position = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      const segments = edges.length / 6;
      const drawn = Math.min(Math.max((t - i * 0.45) / 1.1, 0), 1) * segments;
      for (let s = 0; s < segments; s++) {
        const k = Math.min(Math.max(drawn - s, 0), 1), a = s * 6;
        for (let c = 0; c < 3; c++) position.array[a + 3 + c] = edges[a + c] + (edges[a + 3 + c] - edges[a + c]) * k;
      }
      position.needsUpdate = true;
      line.visible = drawn > 0;
      // a soft tint per slice, with the grains as a quiet texture on top
      (fill.material as THREE.MeshBasicMaterial).opacity = Math.min(Math.max(t - 0.9 - i * 0.45, 0), 1) * [0.22, 0.13, 0.06][i];
      grains.reveal(Math.min(Math.max((t - 0.9 - i * 0.45) / 1.2, 0), 1));
      label.material.opacity = Math.min(Math.max((t - 2.1) / 0.6, 0), 1);
      const open = Math.min(Math.max((t - 2.1) / 0.8, 0), 1);
      const gap = 0.18 * open * (2 - open);
      line.parent!.position.set(dx * gap, dy * gap, 0);
    });
    group.rotation.set(-0.75, reduced ? 0 : Math.sin(now / 2400) * 0.22, 0);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  }

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.position.set(0, 0, Math.max(10.5, 11 / camera.aspect));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host);

  return {
    show(mix: readonly number[]) { resize(); set(mix); cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); },
    stop() { cancelAnimationFrame(frame); },
  };
}