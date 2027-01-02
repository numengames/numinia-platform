// The sun's shadow box: its size per quality, where it sits and how far it is pushed off surfaces. CPU arithmetic only —
// no extra pass, no larger map, nothing at all on tiers drawn without shadows.
import * as THREE from "three/webgpu";
import type { Sombras } from "./calidad.ts";

/** Half side (m) of the orthographic shadow box, per quality. */
export const SOMBRA_LADO_M: Record<Sombras, number> = { no: 0, baja: 20, media: 30, alta: 40 };

/** Share of the half side the box is pushed towards where the camera looks: more shadowed ground in view, same map. */
export const SOMBRA_ADELANTO = 0.35;

/** The normal bias follows the texel (m): coarse maps need more to avoid acne, fine maps less so shadows stay attached. */
export const sesgoNormal = (lado: number, px: number): number => ((2 * lado) / px) * 0.5;

const ejeX = new THREE.Vector3(), ejeY = new THREE.Vector3(), ARRIBA = new THREE.Vector3(0, 1, 0);

/**
 * The box's centre for a focus on the floor and a view direction (unit). It leans forward with the horizontal part of the view
 * (smoothly nothing when looking straight down) and then moves in whole texels across the light's own plane, so shadow edges
 * do not crawl while the player walks or turns. `luz` is the unit direction towards the light.
 */
export function centroSombra(foco: { x: number; z: number }, mirada: { x: number; z: number }, luz: THREE.Vector3, lado: number, px: number, out = new THREE.Vector3()): THREE.Vector3 {
  out.set(foco.x + mirada.x * lado * SOMBRA_ADELANTO, 0, foco.z + mirada.z * lado * SOMBRA_ADELANTO);
  // the same axes as the shadow camera's lookAt; a light straight overhead has no cross product with "up"
  ejeX.crossVectors(ARRIBA, luz);
  if (ejeX.lengthSq() < 1e-10) ejeX.set(1, 0, 0); else ejeX.normalize();
  ejeY.crossVectors(luz, ejeX).normalize();
  const texel = (2 * lado) / px, a = out.dot(ejeX), b = out.dot(ejeY);
  return out.addScaledVector(ejeX, Math.round(a / texel) * texel - a).addScaledVector(ejeY, Math.round(b / texel) * texel - b);
}
