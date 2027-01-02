// MIS-044: the holds of apoyos-trepar.ts on a VRM's normalized bones: a two-bone reach for each arm and leg over whatever the clip
// (or the reach pose) left, and the hips shifted over the holding foot. Solved in world space, so it is the same for VRM 0.x and 1.0.
// Loaded with the other postures (the late half, avatares-vrm.ts). Render only: it never moves the body, the simulation does.
import * as THREE from "three/webgpu";
import type { VRMHumanBoneName } from "@pixiv/three-vrm";
import type { Copia } from "./avatares-vrm.ts";
import type { CaraAhora, Trepa } from "./avatares-trepar.ts";
import { medidasDe, nuevosApoyos, seguirApoyos, type Apoyos, type Medidas } from "./apoyos-trepar.ts";
import { INCLINA_RAD, rematar, SUELTA_M, type Talla } from "./remate-trepar.ts";

/** From the body's centre to a face it touches: at least the body's radius, at most radius + the simulation's grab distance. */
const CARA_MIN_M = 0.35, CARA_MAX_M = 0.47;
/** Under the edge by less than this (m) the face itself no longer answers, only its edge. */
const FILO_M = 0.45;
/** How far short of the face the wrists and the ankles stop (m): the hand and the sole take the rest. */
const HUECO_MANO_M = 0.05, HUECO_PIE_M = 0.13, DESPEGUE_M = 0.07;
const CADENAS = [["leftUpperArm", "leftLowerArm", "leftHand"], ["rightUpperArm", "rightLowerArm", "rightHand"], ["leftUpperLeg", "leftLowerLeg", "leftFoot"], ["rightUpperLeg", "rightLowerLeg", "rightFoot"]] as const;

type Estado = { apoyos: Apoyos; medidas: Medidas | null; talla: Talla; arrimo: number; cara: number; plano: number; /** MIS-046: height of the top edge, once met */ filo: number | null; guardado: { n: THREE.Object3D; q: THREE.Quaternion; p: THREE.Vector3 }[]; puestos: number };
const estados = new WeakMap<Copia, Estado>();

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Vector3();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _meta = new THREE.Vector3(), _polo = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qi = new THREE.Quaternion();

function guardar(e: Estado, n: THREE.Object3D): void {
  const g = e.guardado[e.puestos] ??= { n, q: new THREE.Quaternion(), p: new THREE.Vector3() };
  g.n = n; g.q.copy(n.quaternion); g.p.copy(n.position); e.puestos++;
}

/** Before the mixer: put back what the last frame changed (the mixer only writes what its clip changes). */
export function quitarApoyos(c: Copia): void {
  const e = estados.get(c);
  if (!e) return;
  while (e.puestos > 0) { const g = e.guardado[--e.puestos]; g.n.quaternion.copy(g.q); g.n.position.copy(g.p); }
}

/** Turn `n` by the world rotation that takes direction `de` to `a`, by `peso`. */
function girar(e: Estado, n: THREE.Object3D, de: THREE.Vector3, a: THREE.Vector3, peso: number): void {
  _q.setFromUnitVectors(de.normalize(), a.normalize());
  if (peso < 1) _q.slerp(_qi.identity(), 1 - peso);
  n.parent!.getWorldQuaternion(_qp);
  guardar(e, n);
  n.quaternion.premultiply(_qp).premultiply(_q).premultiply(_qp.invert());
  n.updateWorldMatrix(false, true);
}

/** Lean `n` by `rad` about the level world axis (ex, ez). */
function inclinar(e: Estado, n: THREE.Object3D, ex: number, ez: number, rad: number): void {
  _q.setFromAxisAngle(_v.set(ex, 0, ez), rad);
  n.parent!.getWorldQuaternion(_qp);
  guardar(e, n);
  n.quaternion.premultiply(_qp).premultiply(_q).premultiply(_qp.invert());
  n.updateWorldMatrix(false, true);
}

/** Two bones: put `fin` on `meta`, the middle joint bent towards `polo`. */
function alcanzar(e: Estado, raiz: THREE.Object3D, medio: THREE.Object3D, fin: THREE.Object3D, meta: THREE.Vector3, polo: THREE.Vector3, peso: number): void {
  raiz.updateWorldMatrix(true, true);
  _a.setFromMatrixPosition(raiz.matrixWorld); _b.setFromMatrixPosition(medio.matrixWorld); _c.setFromMatrixPosition(fin.matrixWorld);
  const l1 = _a.distanceTo(_b), l2 = _b.distanceTo(_c);
  if (l1 < 1e-3 || l2 < 1e-3) return;
  _d.copy(meta).sub(_a);
  const largo = Math.max(Math.abs(l1 - l2) + 1e-3, Math.min(l1 + l2 - 1e-3, _d.length()));
  _d.normalize();
  _p.copy(polo).addScaledVector(_d, -polo.dot(_d)).normalize();
  const cos = Math.max(-1, Math.min(1, (l1 * l1 + largo * largo - l2 * l2) / (2 * l1 * largo)));
  _m.copy(_a).addScaledVector(_d, l1 * cos).addScaledVector(_p, l1 * Math.sqrt(1 - cos * cos));
  girar(e, raiz, _v.copy(_b).sub(_a), _w.copy(_m).sub(_a), peso);
  _b.setFromMatrixPosition(medio.matrixWorld); _c.setFromMatrixPosition(fin.matrixWorld);
  _m.copy(_a).addScaledVector(_d, largo);
  girar(e, medio, _v.copy(_c).sub(_b), _w.copy(_m).sub(_b), peso);
}

/** This rig's sizes, from its bones (distances: whatever pose it is in). `arrimo` = how much closer to the face the hips go, so short
 * arms reach it too. */
function medir(h: Copia["humanoid"], cadera: number, cara: number): { medidas: Medidas; talla: Talla; arrimo: number } {
  const en = (n: VRMHumanBoneName) => h.getNormalizedBoneNode(n)!.getWorldPosition(new THREE.Vector3());
  const hi = en("leftUpperArm"), hd = en("rightUpperArm"), ci = en("leftUpperLeg"), cd = en("rightUpperLeg");
  const largo = (a: THREE.Vector3, b: VRMHumanBoneName, d: VRMHumanBoneName) => { const m = en(b); return a.distanceTo(m) + m.distanceTo(en(d)); };
  const brazo = largo(hi, "leftLowerArm", "leftHand"), pierna = largo(ci, "leftLowerLeg", "leftFoot");
  const torso = hi.clone().add(hd).multiplyScalar(0.5).distanceTo(en("hips"));
  const hasta = cara - HUECO_MANO_M, arrimo = Math.max(0, Math.min(0.2, hasta - 0.55 * brazo));
  return { arrimo, talla: { hombro: cadera + torso, cadera, brazo, pie: Math.max(0.03, cadera + h.getNormalizedBoneNode("leftUpperLeg")!.position.y - pierna) }, medidas: medidasDe({ hombro: cadera + torso, anchoHombro: hi.distanceTo(hd) / 2, brazo, cadera, anchoCadera: ci.distanceTo(cd) / 2, pierna, fondo: hasta - arrimo }) };
}

/** MIS-046: is the body so far over the edge that nothing holds any more? Ask before the mixer: the caller lets go through a seam. */
export function pasadoElBorde(c: Copia, t: Trepa, x: number, z: number): boolean {
  const e = estados.get(c);
  return !!e && e.apoyos.listo && e.filo !== null && x * Math.round(Math.sin(t.rumbo)) + z * Math.round(Math.cos(t.rumbo)) - e.plano > SUELTA_M;
}

/** After the mixer and the other postures, before `humanoid.update()`: the holds on the face for a climbing body (nothing otherwise).
 * `cara` = the climbable face against a point (the question avatares-trepar.ts asks), `suelo` = the ground under the body. */
export function apoyarEnPared(c: Copia, t: Trepa, cara: CaraAhora, suelo: number, dt: number, reducido: boolean): void {
  let e = estados.get(c);
  const peso = t.peso;
  t.bajadaBorde = 0;
  if (!(peso > 0)) { if (e) e.apoyos.listo = false; return; }
  e ??= { apoyos: nuevosApoyos(), medidas: null, talla: { hombro: 1, cadera: 1, brazo: 1, pie: 0.1 }, arrimo: 0, cara: CARA_MIN_M, plano: 0, filo: null, guardado: [], puestos: 0 };
  estados.set(c, e);
  const h = c.humanoid, hueso = (n: VRMHumanBoneName) => h.getNormalizedBoneNode(n);
  const cadera = hueso("hips");
  if (!cadera) return;
  const sx = Math.round(Math.sin(t.rumbo)), sz = Math.round(Math.cos(t.rumbo)); // into the face
  const dx = -sz, dz = sx; // the climber's right
  const { x, y, z } = c.raiz.position;
  const a = e.apoyos, u = x * dx + z * dz, k = c.plantilla.cadera / 0.9;
  if (!a.listo) {
    if (!t.activa) return;
    let cerca = 0, lejos = CARA_MAX_M - CARA_MIN_M; // how far back the face is still within reach says how far it is
    for (let i = 0; i < 5; i++) { const m = (cerca + lejos) / 2; if (cara(x - sx * m, y, z - sz * m)) cerca = m; else lejos = m; }
    e.cara = CARA_MAX_M - cerca;
    c.raiz.updateWorldMatrix(true, true);
    Object.assign(e, medir(h, c.plantilla.cadera, e.cara));
    e.filo = null; e.plano = x * sx + z * sz + e.cara;
  }
  const medidas = e.medidas!;
  const hondo = x * sx + z * sz; // how far into the face the body is
  const aqui = t.activa ? cara(x, y, z) : null;
  if (aqui?.falta !== undefined) e.filo = y + aqui.falta;
  // MIS-046: past the edge the holds stay where they were in the world: the hands push on the lip and each foot steps up in its turn
  const encima = a.listo && e.filo !== null && y > e.filo - 0.2 && hondo - e.plano > 0.02 - e.cara;
  if (encima) {
    a.u = u; a.y = y; a.cargaU = a.cargaH = 0;
  } else if (t.activa) {
    if (aqui) e.plano = hondo + e.cara;
    const filo = e.filo !== null && y > e.filo - FILO_M ? e.filo : null;
    const tope = (pu: number, ph: number): number => {
      if (filo !== null) return Math.min(ph, filo);
      const px = x + dx * (pu - u), pz = z + dz * (pu - u);
      // The edge query gives the exact remaining height inside the last step.
      // Prefer it to a moving binary-search bracket that shakes planted wrists.
      const hay = (alto: number) => cara(px, alto - 0.4, pz);
      const high = hay(ph);
      if (high) return high.falta === undefined ? ph : Math.min(ph, ph - 0.4 + high.falta);
      let lo = y, hi = ph;
      if (!hay(lo)) return ph; // nothing beside the body at this u: not an edge to judge
      for (let i = 0; i < 6; i++) {
        const m = (lo + hi) / 2, face = hay(m);
        if (face?.falta !== undefined) return Math.min(ph, m - 0.4 + face.falta);
        if (face) lo = m; else hi = m;
      }
      return lo;
    };
    seguirApoyos(a, u, y, dt, medidas, tope, filo !== null && suelo > filo - 0.05 ? -Infinity : suelo); // the top is no floor for feet still on the face
    if (a.borde === 1) e.filo = a.alturaBorde;
  } else if (a.listo) { // letting go (a jump, the mantle): the holds come along with the body while the weight fades
    for (const l of a.limbs) { l.u += u - a.u; l.h += y - a.y; }
    a.u = u; a.y = y;
    e.plano = hondo + e.cara; e.filo = null;
  }
  const rem = e.filo === null ? null : rematar(e.filo - y, hondo - e.plano, e.cara, e.talla);
  if (rem) {
    // Start recovering as the feet take the load. At release the orbit spring
    // is already heading back up; it never receives the lateral weight sway.
    t.bajadaBorde = rem.baja * peso * (rem.pies[0] + rem.pies[1]) / 2;
  }
  c.raiz.updateWorldMatrix(true, true);
  { // reduced motion: no sway of the weight; hips close to the face (short arms) and the push over the edge are pose, not sway
    // Transfer the load to the palms before the feet leave the wall, not in one frame at the lip.
    const vaiven = reducido ? 0 : 1 - (rem?.inclina ?? 0) / INCLINA_RAD;
    cadera.parent!.getWorldQuaternion(_qp).invert();
    cadera.parent!.getWorldScale(_w);
    guardar(e, cadera);
    cadera.position.add(_v.set(dx * a.cargaU * vaiven + sx * e.arrimo, a.cargaH * vaiven - (rem?.baja ?? 0), dz * a.cargaU * vaiven + sz * e.arrimo).multiplyScalar(peso).applyQuaternion(_qp).divide(_w));
    cadera.updateWorldMatrix(false, true);
    if (rem && rem.inclina > 0) { // the chest over the edge, the head still looking ahead
      const tronco = hueso("spine"), cuello = hueso("neck") ?? hueso("head");
      if (tronco) inclinar(e, tronco, sz, -sx, rem.inclina * peso);
      if (cuello) inclinar(e, cuello, sz, -sx, -0.7 * rem.inclina * peso);
    }
  }
  for (let i = 0; i < 4; i++) {
    const [r, m, f] = CADENAS[i], raiz = hueso(r), medio = hueso(m), fin = hueso(f);
    if (!raiz || !medio || !fin) continue;
    const l = a.limbs[i], mano = i < 2, lado = i & 1 ? 1 : -1;
    const fondo = (encima && mano ? e.plano - hondo : e.cara) - (mano ? HUECO_MANO_M : HUECO_PIE_M) * k - (reducido ? 0 : DESPEGUE_M * l.aire);
    _meta.set(x + sx * fondo + dx * (l.u - u), l.h, z + sz * fondo + dz * (l.u - u));
    if (encima && rem && !mano) { // from its hold on the face, up over the edge and under the hips
      const s = 1 - rem.pies[i - 2], sube = 1 - (1 - s) ** 3, uf = u + lado * Math.abs(medidas.u[i]) * 0.6;
      const f0 = e.plano - hondo - HUECO_PIE_M * k, pu = l.u + (uf - l.u) * s, pf = f0 * (1 - s);
      _meta.set(x + sx * pf + dx * (pu - u), l.h + (y + e.talla.pie - l.h) * sube + 0.1 * k * Math.sin(Math.PI * s), z + sz * pf + dz * (pu - u));
    }
    // elbows down and out, away from the face; knees out to the sides (the frog of a boulderer), never into the wall
    if (mano) _polo.set(dx * lado * 0.7 - sx * 0.3, -0.65, dz * lado * 0.7 - sz * 0.3);
    else _polo.set(dx * lado + sx * 0.15, 0.2, dz * lado + sz * 0.15);
    if (encima && rem && !mano) _polo.set(sx + dx * lado * 0.3, 0.3, sz + dz * lado * 0.3); // the knee comes up in front
    alcanzar(e, raiz, medio, fin, _meta, _polo, peso);
  }
}
