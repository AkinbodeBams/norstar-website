import {
  BufferGeometry, Color, Group, Line, LineBasicMaterial,
  Mesh, MeshBasicMaterial, OrthographicCamera, Scene, SphereGeometry, TorusGeometry,
  Vector3, WebGLRenderer,
} from 'three';

const COUNT = 6;
const RADIUS = 3.18;
const OFFSET = Math.PI / 6;

export function createPurposeMap(map: HTMLElement) {
  const mount = map.querySelector<HTMLElement>('.hero-map-canvas')!;
  const nodes = [...map.querySelectorAll<HTMLElement>('.map-node')];
  let renderer: WebGLRenderer | undefined;
  let frame = 0;
  let visible = false;
  let disposed = false;

  const start = async () => {
    if (disposed) return;

    const scene = new Scene();
    const camera = new OrthographicCamera(-4.6, 4.6, 4.6, -4.6, 0.1, 30);
    camera.position.set(0, 0, 12);
    camera.lookAt(0, 0, 0);
    renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    mount.appendChild(renderer.domElement);

    const circuit = new Group();
    scene.add(circuit);
    const gold = new Color('#f4cd75');
    const pale = new Color('#91acc6');
    const lineMaterial = new LineBasicMaterial({ color: gold, transparent: true, opacity: 0.62 });
    const dotMaterial = new MeshBasicMaterial({ color: gold });
    const dotGeometry = new SphereGeometry(0.065, 10, 8);
    for (let i = 0; i < COUNT; i++) {
      const a = OFFSET + i * Math.PI * 2 / COUNT;
      const x = Math.cos(a) * RADIUS;
      const y = Math.sin(a) * RADIUS;
      const geometry = new BufferGeometry().setFromPoints([new Vector3(0, 0, -0.45), new Vector3(x, y, -0.45)]);
      circuit.add(new Line(geometry, lineMaterial));
      const dot = new Mesh(dotGeometry, dotMaterial);
      dot.position.set(x, y, -0.45);
      circuit.add(dot);
    }
    const orbitMaterial = new MeshBasicMaterial({ color: pale, transparent: true, opacity: 0.18, depthWrite: false });
    for (const radius of [2.15, RADIUS, 3.62]) {
      const orbit = new Mesh(new TorusGeometry(radius, 0.012, 3, 96), orbitMaterial);
      orbit.position.z = -0.65;
      scene.add(orbit);
    }

    const resize = () => {
      const { width, height } = mount.getBoundingClientRect();
      if (!width || !height || !renderer) return;
      renderer.setSize(width, height, false);
      const aspect = width / height;
      camera.left = -4.6 * aspect;
      camera.right = 4.6 * aspect;
      camera.top = 4.6;
      camera.bottom = -4.6;
      camera.updateProjectionMatrix();
    };
    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(mount);
    resize();

    let last = performance.now();
    let angle = 0;
    const render = (now: number) => {
      if (!visible || document.hidden || disposed || !renderer) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      angle += dt * 0.105;
      circuit.rotation.z = angle;
      for (let i = 0; i < COUNT; i++) {
        const a = OFFSET + i * Math.PI * 2 / COUNT + angle;
        const x = Math.cos(a) * RADIUS;
        const y = Math.sin(a) * RADIUS;
        const point = new Vector3(x, y, -0.45).project(camera);
        nodes[i].style.left = `${(point.x + 1) * 50}%`;
        nodes[i].style.top = `${(1 - point.y) * 50}%`;
      }
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    const visibility = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(render);
      }
    }, { threshold: 0.05 });
    visibility.observe(map);
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    renderer.render(scene, camera);
    map.dataset.live = 'true';
    // Keep all GPU work scoped to this section and release it when Astro swaps pages.
    document.addEventListener('astro:before-swap', () => {
      disposed = true;
      cancelAnimationFrame(frame);
      visibility.disconnect();
      sizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      circuit.traverse((item) => { if (item instanceof Mesh || item instanceof Line) item.geometry.dispose(); });
      for (const item of scene.children) if (item instanceof Mesh) item.geometry.dispose();
      lineMaterial.dispose(); dotMaterial.dispose(); orbitMaterial.dispose();
      renderer?.dispose();
    }, { once: true });
  };
  return () => { void start().catch(() => { renderer?.dispose(); mount.replaceChildren(); }); };
}
