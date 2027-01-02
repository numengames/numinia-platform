// MIS-046: the seam between two poses. When a pose has to be cut (a third clip in the middle of a fade, a crawl that becomes a swim), the
// difference between what was drawn last and what the new pose says is kept, and let go over COSTURA_S: the new pose plays from its first
// frame and the body never jumps. It costs nothing while there is no seam. Late half (avatares-vrm.ts re-exports it). Render only.
import * as THREE from "three/webgpu";
import type { VRMHumanBoneName } from "@pixiv/three-vrm";
import type { Copia } from "./avatares-vrm.ts";

/** Seconds a seam takes to go. */
export const COSTURA_S = 0.25;
const HUESOS: readonly VRMHumanBoneName[] = ["hips", "spine", "chest", "upperChest", "neck", "head", "leftShoulder", "leftUpperArm", "leftLowerArm", "leftHand", "rightShoulder", "rightUpperArm",
  "rightLowerArm", "rightHand", "leftUpperLeg", "leftLowerLeg", "leftFoot", "leftToes", "rightUpperLeg", "rightLowerLeg", "rightFoot", "rightToes"];

type Punto = { n: THREE.Object3D; /** drawn last, then the difference to the new pose */ q: THREE.Quaternion; p: THREE.Vector3; /** the pose without the seam, to give it back */ q0: THREE.Quaternion; p0: THREE.Vector3 };
type Costura = { puntos: Punto[]; t: number; nueva: boolean; puesta: boolean };
const costuras = new WeakMap<Copia, Costura>();
const _q = new THREE.Quaternion(), ARRIBA = new THREE.Vector3(0, 1, 0);

/** Keep the pose drawn last: call it before anything of this frame touches the bones. A seam inside a seam starts from what was drawn.
 * `giro` = how much the caller turns the whole body at once in this frame (rad about the vertical): the seam turns it little by little too. */
export function coser(c: Copia, giro = 0): void {
  let s = costuras.get(c);
  if (!s) {
    s = { puntos: [], t: 0, nueva: false, puesta: false };
    for (const nombre of HUESOS) { const n = c.humanoid.getNormalizedBoneNode(nombre); if (n) s.puntos.push({ n, q: new THREE.Quaternion(), p: new THREE.Vector3(), q0: new THREE.Quaternion(), p0: new THREE.Vector3() }); }
    costuras.set(c, s);
  }
  if (!s.nueva) for (const x of s.puntos) { x.q.copy(x.n.quaternion); x.p.copy(x.n.position); } // else already kept in this frame
  s.t = 0; s.nueva = true;
  if (giro && s.puntos.length) { const x = s.puntos[0]; _q.setFromAxisAngle(ARRIBA, -giro); x.q.premultiply(_q); x.p.applyQuaternion(_q); } // the hips carry the rest
}

/** Before the mixer: the bones as they were without the seam. */
export function descoser(c: Copia): void {
  const s = costuras.get(c);
  if (!s?.puesta) return;
  for (const x of s.puntos) { x.n.quaternion.copy(x.q0); x.n.position.copy(x.p0); }
  s.puesta = false;
}

/** The body goes back to the pool: no seam for whoever wears it next. */
export function olvidarCostura(c: Copia): void { descoser(c); costuras.delete(c); }

/** After every other pose and before `humanoid.update()`: what is left of the difference, over the new pose. False once it is gone. */
export function ponerCostura(c: Copia, dt: number): boolean {
  const s = costuras.get(c);
  if (!s) return false;
  if (s.nueva) for (const x of s.puntos) { x.q.multiply(_q.copy(x.n.quaternion).invert()); x.p.sub(x.n.position); }
  s.nueva = false;
  s.t = Math.min(1, s.t + dt / COSTURA_S);
  const k = 1 - s.t * s.t * (3 - 2 * s.t);
  if (k <= 0) return false;
  for (const x of s.puntos) {
    x.q0.copy(x.n.quaternion); x.p0.copy(x.n.position);
    x.n.quaternion.premultiply(_q.identity().slerp(x.q, k));
    x.n.position.addScaledVector(x.p, k);
  }
  s.puesta = true;
  return true;
}
