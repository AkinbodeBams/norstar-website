import * as THREE from "three";

// A crane lays a block wall, course by course, then starts again.
const stage = document.querySelector<HTMLElement>("[data-works]")!;

function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  stage.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1.8));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(6, 12, 9);
  scene.add(sun);

  const concrete = new THREE.MeshStandardMaterial({ color: 0x9b9995, roughness: 0.95 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0b44c, roughness: 0.6 });
  const box = (w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };

  box(20, 0.3, 4, new THREE.MeshStandardMaterial({ color: 0x1b2c4f }), 0, -0.65);
  box(0.5, 10, 0.5, gold, -8, 4.5); // mast
  box(17, 0.4, 0.4, gold, -0.5, 9.5); // jib
  const trolley = box(0.8, 0.35, 0.8, gold, 0, 9.15);
  const cable = box(0.06, 1, 0.06, gold);

  // Staggered courses, as in a real wall.
  const spots = [0, 1, 2, 3].flatMap((row) =>
    Array.from({ length: 5 - (row % 2) }, (_, i) => new THREE.Vector2(-4 + i * 2.04 + (row % 2) * 1.02, row)),
  );
  const blocks = spots.map(() => box(2, 0.94, 1, concrete));

  const PER_BLOCK = 0.9;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ease = (v: number) => v * v * (3 - 2 * v);

  function frame(now: number) {
    const t = still ? spots.length : (now / 1000 / PER_BLOCK) % (spots.length + 3);
    const current = Math.min(Math.floor(t), spots.length - 1);
    const p = t >= spots.length ? 1 : ease(t - current);
    let hook = new THREE.Vector2(0, 7);
    blocks.forEach((block, i) => {
      block.visible = i <= current;
      block.position.set(spots[i].x, spots[i].y, 0);
      if (i === current && p < 1) {
        // Travel along the jib, then lower into place.
        const x = THREE.MathUtils.lerp(-6.5, spots[i].x, Math.min(p * 2, 1));
        const y = THREE.MathUtils.lerp(7, spots[i].y, Math.max(p * 2 - 1, 0));
        block.position.set(x, y, 0);
        hook = new THREE.Vector2(x, y);
      }
    });
    trolley.position.x = cable.position.x = hook.x;
    const length = 9 - (hook.y + 0.47);
    cable.scale.y = length;
    cable.position.y = 9 - length / 2;
    camera.position.x = still ? 0 : Math.sin(now / 4000) * 3;
    camera.lookAt(-0.5, 4, 0);
    renderer.render(scene, camera);
  }

  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = stage;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, 7, Math.max(10 / (half * camera.aspect), 6.5 / half));
    camera.updateProjectionMatrix();
    frame(performance.now());
  }).observe(stage);
  if (!still) renderer.setAnimationLoop(frame);
}

try {
  start();
} catch {
  stage.remove(); // No WebGL: the message still reads on its own.
}