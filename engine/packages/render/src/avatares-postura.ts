// avatares-postura — the procedural poses of a low crawl and a surface swim: no clip, no asset. The pure part decides the weight, the stroke
// phase and where each limb points; the lower half puts it on the normalized humanoid bones. It lives in the late half (avatares-vrm.ts
// re-exports it), so none of it is in the first load.
import * as THREE from "three/webgpu";
import { CICLO_REPOSO_S, NADO_FUNDIDO_S, alabeoNado, boyaNado, ladoNado } from "./avatares-nado.ts";

/** The simulation's movement modes these poses draw (MODO_REPTANDO, MODO_NADANDO); render never imports the simulation. */
export const POSTURA_REPTANDO = 4, POSTURA_NADANDO = 5;
export const POSTURA_FUNDIDO_S = 0.3;
/** With «reduce motion»: seconds from one static pose to the next. Short, but never a cut (a body that moves 1.5 m in one frame). */
export const POSTURA_BREVE_S = 0.2;
/** Metres travelled in one full cycle of both arms. */
export const CICLO_REPTAR_M = 0.8, CICLO_NADAR_M = 1.6;
const MOVIENDO_MS = 0.1;
/** Clearance over which a resting swimmer loses contact with the bed (metres). */
export const bedClearance = (hip: number): number => Math.max(0.01, hip * 0.2);

/** `t` = linear fade progress, `peso` = eased weight, `reposo` = treading clock (0..1). */
export type EstadoPostura = { modo: 4 | 5; t: number; peso: number; avance: number; fase: number; reposo: number;
  /** Full-strength lean and lift before the outer fade, the source of a crossing, and its remaining weight (1..0). */
  inclinar?: number; sube?: number; deInclinar?: number; deSube?: number; cruce?: number;
  /** Surface and bed-limited hip height relative to the root (m), not world anchors during a leap out. */
  agua?: number; flotacion?: number; saliendo?: boolean;
  /** Foot support fades with clearance under the feet, independently of the stroke. */
  apoyoFondo?: number };
export const nuevaPostura = (): EstadoPostura => ({ modo: POSTURA_REPTANDO, t: 0, peso: 0, avance: 0, fase: 0, reposo: 0 });

const acercar = (v: number, meta: number, dt: number, dura = POSTURA_FUNDIDO_S): number => {
  const paso = Math.max(0, dt) / dura;
  return meta > v ? Math.min(meta, v + paso) : Math.max(meta, v - paso);
};

const suave = (t: number): number => t * t * (3 - 2 * t);

/** One frame: `modo` is what the simulation says now (anything but 4 or 5 fades the pose out). With «reduce motion» nothing cycles: the poses
 * are static and one eases into the next in POSTURA_BREVE_S. A body that does not move keeps its phase.
 * True on the frame in which one posture takes over from the other with the body still in it: the caller sews the bones (postura-costura.ts). */
export function seguirPostura(e: EstadoPostura, modo: number | undefined, velocidad: number, dt: number, reducido: boolean): boolean {
  const activa = modo === POSTURA_REPTANDO || modo === POSTURA_NADANDO;
  const cambia = activa && e.modo !== modo && e.peso > 0;
  if (cambia) {
    // Store the full-strength source. The outer stand-up fade must attenuate BOTH sides
    // of an interrupted crossing, even if the previous pose was only half visible.
    e.deInclinar = e.inclinar;
    e.deSube = e.sube;
    e.cruce = 1;
  }
  if (activa) e.modo = modo;
  const mueve = activa && velocidad > MOVIENDO_MS;
  const nada = e.modo === POSTURA_NADANDO, dura = reducido ? POSTURA_BREVE_S : nada ? NADO_FUNDIDO_S : POSTURA_FUNDIDO_S;
  e.saliendo = nada && !activa;
  if (!nada) e.agua = e.flotacion = undefined;
  e.t = acercar(e.t, activa ? 1 : 0, dt, dura);
  if (!nada || e.t === 0) e.apoyoFondo = undefined;
  e.peso = suave(e.t); // same curve on both sides: switching mode or preference cannot change weight by itself
  if (activa || !nada) e.avance = acercar(e.avance, mueve ? 1 : 0, dt, dura); // leaving the water keeps the stroke it had
  if (reducido) e.fase = e.reposo = 0;
  else {
    if (nada) e.reposo = (e.reposo + Math.max(0, dt) / CICLO_REPOSO_S) % 1;
    if (mueve) e.fase = (e.fase + velocidad * Math.max(0, dt) / (nada ? CICLO_NADAR_M : CICLO_REPTAR_M)) % 1;
  }
  if (e.cruce) e.cruce = acercar(e.cruce, 0, dt, reducido ? POSTURA_BREVE_S : NADO_FUNDIDO_S);
  if (e.peso === 0) { e.cruce = 0; e.agua = e.flotacion = undefined; e.avance = 0; e.fase = 0; e.reposo = 0; }
  return cambia;
}

/** Is it still easing (the page must keep drawing although the body stands still)? */
export const posturaEnCurso = (e: EstadoPostura): boolean => (e.peso > 0 && e.peso < 1) || (e.avance > 0 && e.avance < 1) || (e.cruce ?? 0) > 0;

const mezcla = (a: number, b: number, k: number): number => a + (b - a) * k;

/** The whole body: forward tilt (rad) and the height of the hips over the root (m). `cadera` = the model's standing hip height; `agua` = the
 * water surface over the root (m), undefined when the page does not tell (the hips then stay at standing height). */
export function cuerpoDePostura(e: EstadoPostura, cadera: number, agua: number | undefined, reducido: boolean): { inclinar: number; altura: number } {
  if (e.modo === POSTURA_REPTANDO) return { inclinar: 1.45, altura: cadera * 0.34 };
  const k = suave(e.avance); // reduced motion stops the clocks, not the transition to rest
  const bob = reducido ? 0 : boyaNado(e.reposo, k, cadera) * (1 - (e.apoyoFondo ?? 0));
  return { inclinar: mezcla(0.35, 1.35, k), altura: agua === undefined ? cadera : agua - mezcla(cadera * 0.5, 0.08, k) + bob };
}

/** What is drawn of it, already weighted: the lean (rad) and how far the hips go over their standing height (m, negative = lower). */
export function cuerpoDibujado(e: EstadoPostura, cadera: number, agua: number | undefined, reducido: boolean, suelo = -Infinity, bank = 0): { inclinar: number; sube: number } {
  if (e.modo === POSTURA_NADANDO && !e.saliendo) {
    if (agua !== undefined) e.agua = agua;
    e.apoyoFondo = suave(Math.max(0, Math.min(1, 1 + suelo / bedClearance(cadera))));
  }
  const t = cuerpoDePostura(e, cadera, e.agua, reducido), k = suave(e.cruce ?? 0);
  // Reserve standing leg room at rest, less as the legs trail behind. The bed is relative to the same root.
  if (e.modo === POSTURA_NADANDO) {
    const stroke = suave(e.avance);
    const espacio = cadera * (1 - 0.4 * stroke);
    // Only the supported part follows the drawn bed. A leap keeps the last relative lift.
    const support = (e.apoyoFondo ?? 0) * (1 - stroke);
    if (e.saliendo) t.altura = e.flotacion ?? t.altura;
    t.altura = Math.max(t.altura, Math.min(0, suelo) + espacio + bank * support);
    if (!e.saliendo) e.flotacion = t.altura;
  }
  e.inclinar = mezcla(t.inclinar, e.deInclinar ?? 0, k);
  e.sube = mezcla(t.altura - cadera, e.deSube ?? 0, k);
  return { inclinar: e.inclinar * e.peso, sube: e.sube * e.peso };
}

/** A direction in the body's own frame: x = out to that limb's side, y = up along the spine, z = out of the chest. */
export type Dir = readonly [number, number, number];
export type Miembro = { brazo: Dir; antebrazo: Dir; muslo: Dir; pierna: Dir };

function reptar(ciclo: number, a: number): Miembro {
  const u = 0.5 + 0.5 * Math.sin(2 * Math.PI * ciclo) * a; // 0.5 when still: both sides collected alike
  // elbows out on the ground, hands ahead; the arm that reaches goes with the opposite knee drawn up to the side
  return {
    brazo: [0.75, mezcla(-0.1, 0.9, u), 0.4], antebrazo: [-0.2, mezcla(0.6, 1, u), 0.15],
    muslo: [mezcla(0.1, 0.8, 1 - u), mezcla(-1, -0.35, 1 - u), 0], pierna: [mezcla(0, -0.2, 1 - u), -1, -0.1],
  };
}

/** Both sides at this moment, half a cycle apart. */
export function miembrosDePostura(e: EstadoPostura): { izquierda: Miembro; derecha: Miembro } {
  const de = (otro: boolean) => {
    const ciclo = otro ? (e.fase + 0.5) % 1 : e.fase;
    return e.modo === POSTURA_REPTANDO ? reptar(ciclo, e.avance) : ladoNado(ciclo, e.reposo, otro, e.avance, e.apoyoFondo);
  };
  return { izquierda: de(false), derecha: de(true) };
}

type Huesos = { getNormalizedBoneNode(nombre: never): THREE.Object3D | null };
export type HuesosGuardados = [THREE.Object3D, THREE.Quaternion][];

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _arriba = new THREE.Quaternion(), _medio = new THREE.Quaternion();

/** Give the bones back what they had before the pose. Call before the mixer steps: it only writes what changed, so nothing else would. */
export function quitarPostura(guardados: HuesosGuardados): void {
  for (const [hueso, q] of guardados) hueso.quaternion.copy(q);
  guardados.length = 0;
}

/** The limbs on the bones, blended by `e.peso` over what the clip left. `espejo` = -1 on a VRM 0.x rig (its front is -z), else 1. */
export function ponerPostura(h: Huesos, e: EstadoPostura, espejo: 1 | -1, guardados: HuesosGuardados): void {
  if (e.peso <= 0) return;
  const poner = (nombre: string, q: THREE.Quaternion) => {
    const n = h.getNormalizedBoneNode(nombre as never);
    if (!n) return;
    guardados.push([n, n.quaternion.clone()]);
    n.quaternion.slerp(q, e.peso);
  };
  const g = miembrosDePostura(e);
  for (const [nombre, x, m] of [["left", espejo, g.izquierda], ["right", -espejo, g.derecha]] as const) {
    const dir = (d: Dir) => _d.set(x * d[0], d[1], espejo * d[2]).normalize();
    // arms: from the T pose forward first, then to the target, so the palms face the way of the pull
    const brazo = (d: Dir, out: THREE.Quaternion) => {
      out.setFromUnitVectors(_v.set(x, 0, 0), _d.set(0, 0, espejo));
      return out.premultiply(_q.setFromUnitVectors(_v.set(0, 0, espejo), dir(d)));
    };
    brazo(m.brazo, _arriba); poner(`${nombre}UpperArm`, _arriba);
    brazo(m.antebrazo, _medio); poner(`${nombre}LowerArm`, _medio.premultiply(_arriba.invert())); // the child's turn is relative to its parent's
    _arriba.setFromUnitVectors(_v.set(0, -1, 0), dir(m.muslo)); poner(`${nombre}UpperLeg`, _arriba);
    _medio.setFromUnitVectors(_v.set(0, -1, 0), dir(m.pierna)); poner(`${nombre}LowerLeg`, _medio.premultiply(_arriba.invert()));
    poner(`${nombre}Foot`, _q.set(espejo * Math.sin(0.3), 0, 0, Math.cos(0.3))); // toes pointed
  }
  const nada = e.modo === POSTURA_NADANDO, avance = suave(e.avance), giro = nada ? alabeoNado(e.fase, avance) : 0;
  if (nada) poner("chest", _q.setFromAxisAngle(_v.set(0, 1, 0), giro));
  const alzar = nada ? 0.25 + 0.3 * avance : 0.6; // the head looks ahead of the tilt and stays level while the chest rolls
  for (const [nombre, parte] of [["neck", 0.5], ["head", 0.5]] as const) {
    _arriba.setFromAxisAngle(_v.set(0, 1, 0), -giro * parte);
    poner(nombre, _q.set(-espejo * Math.sin(alzar / 2), 0, 0, Math.cos(alzar / 2)).premultiply(_arriba));
  }
}
