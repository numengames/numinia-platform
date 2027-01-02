// dorso: a flat plane with writing on it (a sign, a picture, a screen's card) reads right from BOTH sides.
// A DoubleSide plane shows its texture through, mirrored, from behind (live QA 2026-12-10: «lo que está escrito, si no
// se le da la vuelta, es un poco raro»); a FrontSide one vanishes from behind. Here the material is FrontSide and the
// mesh's geometry holds TWO faces: the plane and a copy turned half a turn about the plane's own vertical axis. From each
// side you see the face that looks at you, with the texture the right way round, and both cost ONE draw call (A11-M1:
// as two meshes, a world's signs were a quarter of its calls), no shader, the same on every graphics backend.
import * as THREE from "three/webgpu";

/** Give `m` (a plane centred on its own origin) a readable back. `separacion` = how far behind the front the back is
 * drawn (metres, along the plane's own z): 0 for a free-standing plane; the thickness of a board when the plane is stuck
 * on a board's front (otherwise the board would hide the back). Returns `m`. */
export function conDorso<T extends THREE.Mesh>(m: T, separacion = 0): T {
  (m.material as THREE.Material).side = THREE.FrontSide;
  const cara = m.geometry, dorso = cara.clone().rotateY(Math.PI).translate(0, 0, -separacion);
  const dos = new THREE.BufferGeometry();
  for (const k of Object.keys(cara.attributes)) {
    const a = cara.attributes[k] as THREE.BufferAttribute, b = dorso.attributes[k] as THREE.BufferAttribute;
    const out = new Float32Array(a.array.length * 2);
    out.set(a.array); out.set(b.array, a.array.length);
    dos.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize));
  }
  const i = Array.from(cara.index!.array);
  dos.setIndex([...i, ...i.map((v) => v + cara.attributes.position.count)]);
  Object.assign(dos, { parameters: (cara as THREE.PlaneGeometry).parameters }); // width and height stay readable
  cara.dispose(); dorso.dispose();
  m.geometry = dos;
  return m;
}
