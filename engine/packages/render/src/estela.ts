// estela: the trail of a dash. ONE InstancedMesh (MAX_ESTELAS × FANTASMAS small capsules, ink at a soft opacity that fades per instance, no depth write) in one draw call; while
// no trail is alive the mesh is hidden and `actualizar` returns at once: zero cost when idle (phones stay cool). Rules: estela-politica.ts.
import * as THREE from "three/webgpu";
import { ANILLOS, FANTASMAS, MAX_ESTELAS, anillo, brillo, brilloSilueta, dejaEstela, efectoTerminado, escalaDe, fantasmas } from "./estela-politica.ts";
import type { Tramo } from "./estela-politica.ts";
import { duracionMs } from "./impulso-deslizar.ts";
import { attribute } from "three/tsl";
import { ACCION, PAPEL } from "./paleta.ts";
import { anilloConBorde } from "./letra-escena.ts";

const ALFA_MAX = 0.5; // a dash is drawn in ink and paper, never an additive light: that is lost against a bright sky and floor. The fade is per instance (aAlfa).

export type Estela = {
  /** A dash started at `ahora` (ms; in the future for a body drawn late): leave its trail along the glide of the body (ignored when too short). `quieto` = «reduce motion»: no glide, the whole trail at once. */
  poner(t: Tramo & { quieto?: boolean }, ahora: number): void;
  /** Once per frame. Returns whether anything is alive (the power policy keeps drawing while true). */
  actualizar(ahora: number): boolean;
  /** For checks: trails alive. */
  cuantas(): number;
};

export function crearEstela(o: { world: THREE.Object3D }): Estela {
  const geo = new THREE.CapsuleGeometry(0.3, 1.1, 2, 8); geo.translate(0, 0.85, 0); // feet at y = 0, like an avatar
  const alfaDe = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  const nMalla = MAX_ESTELAS * (FANTASMAS + 1), nAnillos = MAX_ESTELAS * ANILLOS;
  const alfaM = alfaDe(nMalla), alfaA = alfaDe(nAnillos);
  geo.setAttribute("aAlfa", alfaM);
  const mat = new THREE.MeshBasicNodeMaterial({ color: ACCION, transparent: true, depthWrite: false, toneMapped: false });
  mat.opacityNode = attribute("aAlfa", "float");
  const matAnillo = new THREE.MeshBasicNodeMaterial({ color: PAPEL, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); // paper body, ink edge
  matAnillo.opacityNode = attribute("aAlfa", "float");
  const malla = new THREE.InstancedMesh(geo, mat, nMalla); // + the silhouette left where the body was (DSH2)
  malla.count = 0; malla.visible = false; malla.frustumCulled = false; malla.name = "estela";
  const geoAnillo = anilloConBorde(0.7, 1, 24, [1, 0, 0, 1]); geoAnillo.rotateX(-Math.PI / 2); geoAnillo.translate(0, 0.05, 0); // DSH2: flat on the ground, 2 m across
  geoAnillo.setAttribute("aAlfa", alfaA);
  const anillos = new THREE.InstancedMesh(geoAnillo, matAnillo, nAnillos);
  anillos.count = 0; anillos.visible = false; anillos.frustumCulled = false; anillos.name = "estela-anillos";
  o.world.add(malla, anillos);
  const vivas: { puntos: ReturnType<typeof fantasmas>; desde: number; quieto: boolean; dur: number; t: Tramo }[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  return {
    poner(t, ahora) {
      if (!dejaEstela(t)) return;
      vivas.push({ puntos: fantasmas(t), desde: ahora, quieto: !!t.quieto, dur: duracionMs(Math.hypot(t.x1 - t.x0, t.z1 - t.z0), t.quieto), t });
      if (vivas.length > MAX_ESTELAS) vivas.shift();
    },
    actualizar(ahora) {
      if (vivas.length === 0) return false;
      for (let k = vivas.length - 1; k >= 0; k--) if (efectoTerminado(ahora - vivas[k].desde, vivas[k].dur)) vivas.splice(k, 1);
      if (vivas.length === 0) { malla.count = 0; malla.visible = false; anillos.count = 0; anillos.visible = false; return false; }
      let n = 0, r = 0;
      for (const v of vivas) {
        const edad = ahora - v.desde;
        const bs = brilloSilueta(edad); // the silhouette left where the body was
        if (bs > 0) { const e = v.quieto ? 1 : 0.6 + 0.4 * bs; p.set(v.t.x0, v.t.y0, v.t.z0); s.set(e, 1, e); m4.compose(p, q, s); malla.setMatrixAt(n, m4); alfaM.setX(n, ALFA_MAX * bs); n++; }
        for (const fin of [false, true]) { // the rings on the ground: one opens where the body left, one closes in where it lands
          const a = anillo(fin, fin ? edad - v.dur : edad, v.quieto); if (a.brillo <= 0) continue;
          p.set(fin ? v.t.x1 : v.t.x0, fin ? v.t.y1 : v.t.y0, fin ? v.t.z1 : v.t.z0); s.set(a.escala, 1, a.escala); m4.compose(p, q, s);
          anillos.setMatrixAt(r, m4); alfaA.setX(r, ALFA_MAX * a.brillo); r++;
        }
        for (let i = 0; i < v.puntos.length; i++) {
          const b = brillo(i, edad, FANTASMAS, v.dur), e = escalaDe(b, v.quieto);
          if (e === 0) continue;
          p.set(v.puntos[i].x, v.puntos[i].y, v.puntos[i].z); s.set(e, 1, e);
          m4.compose(p, q, s); malla.setMatrixAt(n, m4);
          alfaM.setX(n, ALFA_MAX * b); n++;
        }
      }
      malla.count = n; malla.visible = n > 0;
      malla.instanceMatrix.needsUpdate = true; alfaM.needsUpdate = true;
      anillos.count = r; anillos.visible = r > 0;
      if (r > 0) { anillos.instanceMatrix.needsUpdate = true; alfaA.needsUpdate = true; }
      return true;
    },
    cuantas: () => vivas.length,
  };
}
