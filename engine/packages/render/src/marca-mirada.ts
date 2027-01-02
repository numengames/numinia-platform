// marca-mirada (P15): the ONE ring that shows which thing «E: …» is about, so on a table with several things you see which one the
// prompt means. A thing gets a small ring (paper with an ink edge) that faces the camera, as big as the thing (the caller sizes it); a person gets a ring
// lying on the floor at their feet (`suelo`), so it never covers them.
// ONE mesh, geometry and material, made when a person is near or something is offered and reused for every target.
// A flat prompt has no overlapping faces and casts no shadow. Moving it assigns numbers, never objects. It does not
// animate (no pulsing: nothing for «reduce motion» to turn off, nothing that asks for frames) and it is hidden when nothing is offered.
import * as THREE from "three/webgpu";
import { anilloConBorde } from "./letra-escena.ts";
import { PAPEL } from "./paleta.ts";

export const MARCA_COLOR = PAPEL;       // paper body; the edge is ink (in the geometry): it reads over a light floor and in the dark
export const MARCA_GROSOR = 0.14;          // ring thickness as a share of its radius
export type Marca = { x: number; y: number; z: number; r: number; /** lying flat on the floor (a person's feet) instead of facing the camera */ suelo?: boolean };
const PLANO = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2); // the ring is born facing +z; this lays it on the floor, face up

export function createMarcaMirada(o: { world: THREE.Object3D; camera: THREE.Camera }) {
  let malla: THREE.Mesh | null = null;
  let suelo = false;                        // lying on the floor (true) or facing the camera
  let pendiente = false;                    // changed and not drawn yet: the power policy must draw one more frame
  const crear = (): THREE.Mesh => {
    const geo = anilloConBorde(1 - MARCA_GROSOR, 1, 48, [1, 0, 0, 1]); // ink edge, paper body
    const mat = new THREE.MeshBasicMaterial({ color: MARCA_COLOR, vertexColors: true, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false });
    const m = new THREE.Mesh(geo, mat);
    m.userData.sinSombra = true; // the periodic shadow sweep must not re-key this overlay
    m.renderOrder = 12; m.frustumCulled = false; m.visible = false; m.name = "marca-mirada";
    o.world.add(m);
    return m;
  };
  return {
    /** Warm the depth-tested variant without showing it or requesting an extra frame. */
    warmPerson(warm: (mesh: THREE.Mesh) => void): void {
      if (malla) return;
      malla = crear();
      (malla.material as THREE.MeshBasicMaterial).depthTest = true;
      warm(malla);
    },
    /** Mark a thing (centre in metres, radius `r`), or `null` to take the mark away. Same place again = nothing to do. */
    poner(p: Marca | null): void {
      if (!p) { if (malla?.visible) { malla.visible = false; pendiente = true; } return; }
      malla ??= crear();
      const q = malla.position;
      const s = p.suelo === true;
      if (malla.visible && q.x === p.x && q.y === p.y && q.z === p.z && malla.scale.x === p.r && suelo === s) return;
      // QA Simposio 2026-11-11: a person's ring lies on the floor and is depth-tested, so the player's own body in front hides it
      // (with depthTest off it was painted over the player standing between the camera and the person). A thing's ring still shows through.
      if (suelo !== s || !malla.visible) { const m = malla.material as THREE.MeshBasicMaterial; if (m.depthTest !== s) { m.depthTest = s; m.needsUpdate = true; } }
      q.set(p.x, p.y, p.z); malla.scale.setScalar(p.r); suelo = s; malla.visible = true; pendiente = true;
    },
    /** Once per frame: turn the ring to face the camera (or lay it flat). Nothing to do while nothing is marked. */
    update(): void {
      pendiente = false;
      if (malla?.visible) malla.quaternion.copy(suelo ? PLANO : o.camera.quaternion);
    },
    busy(): boolean { return pendiente; },
    /** For checks: is it drawn, where, and how many meshes ever existed (never more than 1). */
    estado(): { visible: boolean; x: number; y: number; z: number; r: number; suelo: boolean; mallas: number } {
      return { visible: !!malla?.visible, x: malla?.position.x ?? 0, y: malla?.position.y ?? 0, z: malla?.position.z ?? 0, r: malla?.scale.x ?? 0, suelo, mallas: malla ? 1 : 0 };
    },
  };
}
