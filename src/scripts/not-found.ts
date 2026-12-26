import * as THREE from "three";

// Hollow blocks (450 × 225 × 225 mm, so 2 × 1 × 1 units) drop into place to spell 404.
const stage = document.querySelector<HTMLElement>("[data-stage]")!;
const FOUR = ["X.X", "X.X", "XXX", "..X", "..X"];
const ZERO = ["XXX", "X.X", "X.X", "X.X", "XXX"];

function hollowBlock() {
  const shape = new THREE.Shape().moveTo(-0.97, -0.5).lineTo(0.97, -0.5).lineTo(0.97, 0.5).lineTo(-0.97, 0.5);
  for (const x of [-0.82, 0.1]) {
    shape.holes.push(new THREE.Path().moveTo(x, -0.3).lineTo(x, 0.3).lineTo(x + 0.72, 0.3).lineTo(x + 0.72, -0.3));
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.94, bevelEnabled: false })
    .rotateX(-Math.PI / 2)
    .translate(0, -0.47, 0);
}

function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  stage.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 300);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1.8));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(8, 14, 10);
  scene.add(sun);

  const spots = [FOUR, ZERO, FOUR].flatMap((glyph, g) =>
    glyph.flatMap((row, r) =>
      [...row].flatMap((cell, c) => (cell === "X" ? [new THREE.Vector3((g * 4 + c) * 2 - 11, 2 - r, 0)] : [])),
    ),
  );
  const blocks = new THREE.InstancedMesh(hollowBlock(), new THREE.MeshStandardMaterial({ roughness: 0.95 }), spots.length);
  const colour = new THREE.Color();
  spots.forEach((_, i) => blocks.setColorAt(i, colour.setHSL(0.1, 0.03, 0.5 + Math.random() * 0.12)));
  blocks.frustumCulled = false;
  const wall = new THREE.Group().add(blocks);
  scene.add(wall);

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const piece = new THREE.Object3D();
  const pointer = new THREE.Vector2();
  let began = performance.now();

  function frame(now: number) {
    const t = still ? 100 : (now - began) / 1000;
    spots.forEach((spot, i) => {
      // Lower courses land first, as a wall is laid.
      const p = THREE.MathUtils.clamp((t - (spot.y + 2) * 0.28 - (spot.x + 11) * 0.02) / 0.7, 0, 1);
      const drop = (1 - p) ** 3;
      piece.position.set(spot.x, spot.y + drop * 16, spot.z);
      piece.rotation.set(drop * 1.2, drop * (i % 2 ? 2 : -2), 0);
      piece.updateMatrix();
      blocks.setMatrixAt(i, piece.matrix);
    });
    blocks.instanceMatrix.needsUpdate = true;
    wall.rotation.y += ((still ? 0 : pointer.x * 0.35 + Math.sin(now / 2600) * 0.12) - wall.rotation.y) * 0.05;
    wall.rotation.x += ((still ? 0 : pointer.y * 0.12) - wall.rotation.x) * 0.05;
    renderer.render(scene, camera);
  }

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = stage;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Far enough back to fit the wall on narrow and wide screens.
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(13 / (half * camera.aspect), 4 / half);
    camera.position.set(0, distance * 0.28, distance);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    if (still) frame(performance.now());
  }).observe(stage);

  if (still) return;
  window.addEventListener("pointermove", (e) => {
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  });
  // Click the wall to lay it again.
  renderer.domElement.addEventListener("click", () => { began = performance.now(); });
  renderer.setAnimationLoop(frame);
}

try {
  start();
} catch {
  // No WebGL: show the number as text.
  stage.innerHTML = '<p class="lost-fallback">404</p>';
}
