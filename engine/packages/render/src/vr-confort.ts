// The comfort vignette: the dark ring stuck to the eyes and the named strengths the player cycles through.
import * as THREE from "three/webgpu";

/** VRL1: the least the vignette darkens while you move or turn with «reduce motion» on (the middle step of the comfort levels). */
export const REDUCIDO_CONFORT = 0.6;
/** MVL1: the comfort vignette's steps, cycled by the wrist/panel «Ajustes» button — never a free dial in VR
 * (a slider needs a ray dragged steadily, which room-scale users rarely have); three named stops are enough. */
export const NIVELES_CONFORT = [0.3, 0.6, 1] as const;
export const NOMBRES_CONFORT = ["bajo", "medio", "alto"] as const;
/** The next comfort value after the current one, wrapping back to the first (pure: no THREE, no DOM). */
export function siguienteConfort(actual: number): number {
  const i = NIVELES_CONFORT.findIndex((v) => Math.abs(v - actual) < 1e-6);
  return NIVELES_CONFORT[(i < 0 ? 0 : i + 1) % NIVELES_CONFORT.length];
}
/** The comfort value's name for the panel («bajo/medio/alto»), the nearest step if it was set to anything else. */
export function nombreConfort(v: number): string {
  let mejor = 0, dist = Infinity;
  NIVELES_CONFORT.forEach((n, i) => { const d = Math.abs(n - v); if (d < dist) { dist = d; mejor = i; } });
  return NOMBRES_CONFORT[mejor];
}

/** A dark ring stuck to the eyes, invisible until you move or turn. */
export function crearVineta() {
  const vc = document.createElement("canvas"); vc.width = vc.height = 128;
  const g = vc.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 20, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(1, "rgba(0,0,0,1)");
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const vignette = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(vc), transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
  );
  vignette.position.set(0, 0, -0.15);
  vignette.renderOrder = 999;
  vignette.frustumCulled = false;
  return vignette;
}
