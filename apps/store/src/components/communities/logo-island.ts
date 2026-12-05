/**
 * The island of a community's 3D mark: its GLB (`model:` in the community's
 * file) turning slowly in the canvas of ModelCanvas.astro, inside the sphere
 * of its cover. Imported only once the canvas scrolls into view, so three.js
 * never reaches the page's own chunk.
 *
 * Layer 0 is the built page: the flat mark under the canvas. This island only
 * swaps it for the model when everything worked — WebGL, the file, a
 * measurable model — and otherwise leaves it alone. It draws no frame while
 * the canvas is off screen or the tab is hidden, and under reduced motion it
 * draws one still frame and no more. The camera frames the model's bounding
 * sphere (lib/viewer-frame.ts), so a model turning on itself never leaves it.
 */

import {
  AmbientLight,
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Scene,
  Sphere,
  Texture,
  Vector3,
  WebGLRenderer,
  type Material,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { frameSphere } from '../../lib/viewer-frame';

/** Vertical field of view; the canvas is square. */
const FOV = 30;
/** The mark stays this much inside the sphere's disc: room to turn without touching its edge. */
const MARGIN = 1.22;
/** Radians per second: a full turn in about fourteen seconds. */
const SPIN = 0.45;
/** The turn a still frame shows under reduced motion: slightly off front, so it reads as solid. */
const STILL_YAW = 0.5;

/** Free what a loaded scene holds on the GPU: geometries, materials, textures. */
function disposeTree(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      for (const value of Object.values(material as unknown as Record<string, unknown>)) {
        if (value instanceof Texture) value.dispose();
      }
      material.dispose();
    }
  });
}

/** Wakes a mark's canvas: loads its model and turns it. Quiet on any failure. */
export function mountLogo(canvas: HTMLCanvasElement): void {
  const url = canvas.dataset['model'];
  if (!url) return;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return;
  }
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const light = new DirectionalLight(0xffffff, Math.PI);
  light.position.set(-0.6, 0.9, 1).normalize();
  scene.add(light, new HemisphereLight(0xfff4e0, 0x2a2420, 0.8), new AmbientLight(0xffffff, 0.6));
  // The model turns about its own centre: it sits, centred, in a pivot.
  const pivot = new Group();
  scene.add(pivot);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let ready = false;
  let onScreen = true;
  let frame = 0;
  let last = 0;

  const fit = (): void => {
    const side = Math.max(1, Math.round(canvas.clientWidth));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // updateStyle=false: the stylesheet owns the canvas's box.
    renderer.setSize(side, side, false);
    if (ready && frame === 0) renderer.render(scene, camera);
  };

  const tick = (time: number): void => {
    frame = requestAnimationFrame(tick);
    const seconds = Math.min((time - last) / 1000, 0.1);
    last = time;
    pivot.rotation.y += seconds * SPIN;
    renderer.render(scene, camera);
  };

  /** One place decides whether frames are being asked for. */
  const sync = (): void => {
    if (!ready) return;
    const run = onScreen && !document.hidden && !reduced.matches;
    if (run && frame === 0) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!run && frame !== 0) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    if (!run) {
      if (reduced.matches) pivot.rotation.y = STILL_YAW;
      renderer.render(scene, camera);
    }
  };

  const loader = new GLTFLoader();
  loader
    .loadAsync(url)
    .then((gltf) => {
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      const box = new Box3().setFromObject(model);
      if (box.isEmpty()) {
        disposeTree(model);
        renderer.dispose();
        return;
      }
      const bounds = box.getBoundingSphere(new Sphere());
      model.position.sub(bounds.center);
      const view = frameSphere(bounds.radius * MARGIN, FOV, 8);
      camera.position.set(0, view.y, view.z);
      camera.lookAt(new Vector3(0, 0, 0));
      camera.near = view.near;
      camera.far = view.far;
      camera.updateProjectionMatrix();
      pivot.add(model);
      ready = true;
      fit();
      sync();
      // Only now does the canvas show: a first frame is already drawn.
      canvas.dataset['modelReady'] = '';
    })
    .catch(() => {
      // The file is not there or not a model: the flat mark stays.
      renderer.dispose();
    });

  new ResizeObserver(fit).observe(canvas);
  new IntersectionObserver((entries) => {
    onScreen = entries.some((entry) => entry.isIntersecting);
    sync();
  }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
}
