// An avatar must carry itself like a person: head up, eyes forward, back straight. Several of the house loops were captured with the head and neck
// dropped (the brisk walk and the jog look at the floor: the gaze measured 27° below the horizon on the default avatar, the idle ones 2–13° below,
// tools/medir-postura.ts) and a trunk that leans for the whole cycle. Those are the loop's own CONSTANTS, not its gait, so (as in marcha-centrada.ts)
// they are taken out once, when the loop is first worn: the cycle's MEAN gaze pitch is brought to the horizon (the neck and the head take it, 60/40)
// and the MEAN trunk lean is brought down to `troncoMax` (the lowest spine bone takes it, and the head follows, so the gaze is levelled AFTER).
// The swing around those means (the nod of a stride, the sway) is left as it is. Pure numbers on the tracks' `values` (quaternions xyzw), in the
// loop's own frame (it faces +z; a turn about +x tips the top forward). No three.js. Idempotent: a loop already upright is below the thresholds.

/** The bones whose cumulative turn makes the gaze and the trunk's lean, root first. */
export const CADENA_POSTURA = ["hips", "spine", "chest", "upperChest", "neck", "head"] as const;

/** Loops that are straightened → how far the trunk may lean on average (rad). The walks and the idle stand nearly straight, the jog a little ahead, the sprint
 * leans as a sprint does (only its gaze is levelled). The seated pose sits upright. */
export const TRONCO_MAX_RAD: Readonly<Record<string, number>> = {
  quieto: 0.05, andar: 0.07, brioso: 0.07, trotar: 0.14, correr: 0.4, sentado: 0.05,
};
/** A mean gaze or trunk error smaller than this (rad, 1°) is left alone. */
export const POSTURA_MIN_RAD = 0.0175;
/** The share of the gaze error that the neck takes (the head takes the rest). */
export const CUELLO_PARTE = 0.6;

type Pista = { values: ArrayLike<number> & { [i: number]: number } };
type Q = [number, number, number, number];

const mul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** Where the unit vector (x,y,z) points after q. */
function girar(q: Q, x: number, y: number, z: number): [number, number, number] {
  const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
  return [x + q[3] * tx + (q[1] * tz - q[2] * ty), y + q[3] * ty + (q[2] * tx - q[0] * tz), z + q[3] * tz + (q[0] * ty - q[1] * tx)];
}

type Cadena = { huesos: string[]; pistas: Map<string, Pista>; n: number };
/** The bones of the chain that have a track, and the number of key frames they share (0 = they do not share one: the loop is left alone). */
function cadenaDe(rot: (hueso: string) => Pista | undefined, hasta: readonly string[]): Cadena {
  const pistas = new Map<string, Pista>(), huesos: string[] = [];
  let n = -1;
  for (const h of hasta) {
    const p = rot(h);
    if (!p) continue;
    const k = Math.floor(p.values.length / 4);
    if (n >= 0 && k !== n) return { huesos: [], pistas, n: 0 };
    n = k; pistas.set(h, p); huesos.push(h);
  }
  return { huesos, pistas, n: Math.max(0, n) };
}
/** The turn of the chain's bones (root to `hasta`) at key frame k. */
function acumulado(c: Cadena, hasta: string, k: number): Q {
  let q: Q = [0, 0, 0, 1];
  for (const h of c.huesos) {
    const v = c.pistas.get(h)!.values;
    q = mul(q, [v[4 * k], v[4 * k + 1], v[4 * k + 2], v[4 * k + 3]]);
    if (h === hasta) break;
  }
  return q;
}
/** The gaze's pitch (rad, + = up) and the trunk's lean (rad, + = forward) at key frame k. */
export function mirada(c: Cadena, k: number): number { const v = girar(acumulado(c, "head", k), 0, 0, 1); return Math.atan2(v[1], Math.hypot(v[0], v[2])); }
/** The head's roll (rad, + = the top leans to the body's left, +x in the loop's frame) at key frame k: a head held straight is 0. */
export function ladeo(c: Cadena, k: number): number { const v = girar(acumulado(c, "head", k), 0, 1, 0); return Math.atan2(v[0], v[1]); }
export function tronco(c: Cadena, k: number, hasta: string): number { const v = girar(acumulado(c, hasta, k), 0, 1, 0); return Math.atan2(v[2], v[1]); }

/** q' = Rx(d) · q on every key frame (a turn about the lateral axis in the parent's frame: everything below follows). */
function cabecear(v: Pista["values"], d: number): void {
  const s = Math.sin(d / 2), c = Math.cos(d / 2);
  for (let k = 0; k + 3 < v.length; k += 4) {
    const x = v[k], y = v[k + 1], z = v[k + 2], w = v[k + 3];
    v[k] = c * x + s * w; v[k + 1] = c * y - s * z; v[k + 2] = c * z + s * y; v[k + 3] = c * w - s * x;
  }
}
/** q' = Rz(d) · q on every key frame (a turn about the forward axis in the parent's frame: d > 0 brings a top leaning left back upright). */
function ladear(v: Pista["values"], d: number): void {
  const s = Math.sin(d / 2), c = Math.cos(d / 2);
  for (let k = 0; k + 3 < v.length; k += 4) {
    const x = v[k], y = v[k + 1], z = v[k + 2], w = v[k + 3];
    v[k] = c * x - s * y; v[k + 1] = c * y + s * x; v[k + 2] = c * z + s * w; v[k + 3] = c * w - s * z;
  }
}
const media = (c: Cadena, f: (k: number) => number): number => { let s = 0; for (let k = 0; k < c.n; k++) s += f(k); return c.n > 0 ? s / c.n : 0; };

export type Erguido = { troncoRad: number; cuelloRad: number; cabezaRad: number; miradaAntesRad: number; troncoAntesRad: number; /** the head's mean sideways roll found before (rad) and what the neck and the head turned to take it out */ ladeoAntesRad: number; ladeoCuelloRad: number; ladeoCabezaRad: number };

/**
 * Straighten a loop in place. `rot(hueso)`: the rotation track of a humanoid bone ("hips", "spine", "chest", "upperChest", "neck", "head"), or undefined.
 * `troncoMax` (rad): the mean lean the trunk may keep. Returns what was turned (0 where nothing was) and the means found before.
 */
export function erguirPostura(rot: (hueso: string) => Pista | undefined, troncoMax: number): Erguido {
  const out: Erguido = { troncoRad: 0, cuelloRad: 0, cabezaRad: 0, miradaAntesRad: 0, troncoAntesRad: 0, ladeoAntesRad: 0, ladeoCuelloRad: 0, ladeoCabezaRad: 0 };
  const c = cadenaDe(rot, CADENA_POSTURA);
  if (c.n === 0 || !c.pistas.has("head")) return out;
  const cima = (["upperChest", "chest", "spine"] as const).find((h) => c.pistas.has(h));
  out.miradaAntesRad = media(c, (k) => mirada(c, k));
  if (cima) {
    out.troncoAntesRad = media(c, (k) => tronco(c, k, cima));
    const baja = out.troncoAntesRad - troncoMax; // + = leans more than allowed
    const base = c.pistas.get("spine") ?? c.pistas.get("chest");
    if (baja > POSTURA_MIN_RAD && base) { cabecear(base.values, -baja); out.troncoRad = -baja; }
  }
  const m = media(c, (k) => mirada(c, k)); // after the trunk: + = looks up
  if (Math.abs(m) >= POSTURA_MIN_RAD) {
    const cuello = c.pistas.get("neck"), cabeza = c.pistas.get("head")!;
    const dc = cuello ? m * CUELLO_PARTE : 0, dh = m - dc; // a turn of +d tips the nose DOWN: looking up by m needs +m
    if (cuello) { cabecear(cuello.values, dc); out.cuelloRad = dc; }
    cabecear(cabeza.values, dh); out.cabezaRad = dh;
  }
  // the head's mean roll (a loop captured with the head cocked to a side: the brisk walk, 8–9°): the neck and the head take it out, 60/40, the swing is kept
  const r = media(c, (k) => ladeo(c, k));
  out.ladeoAntesRad = r;
  if (Math.abs(r) >= POSTURA_MIN_RAD) {
    const cuello = c.pistas.get("neck"), cabeza = c.pistas.get("head")!;
    const dc = cuello ? r * CUELLO_PARTE : 0, dh = r - dc;
    if (cuello) { ladear(cuello.values, dc); out.ladeoCuelloRad = dc; }
    ladear(cabeza.values, dh); out.ladeoCabezaRad = dh;
  }
  return out;
}

/**
 * The same, on the tracks made for ONE avatar (`createVRMAnimationHumanoidTracks`' rotation map, keyed by humanoid bone): only the bones this file really
 * drives take part, so the means are those of what is drawn. `espejo`: a VRM 0.x rig keeps its frame turned half a round (x and z of every turn are
 * negated); the numbers are put back in the loop's own frame for the work and turned again after.
 */
export function erguirEnRig(rotation: { get(hueso: string): Pista | undefined }, espejo: boolean, troncoMax: number): Erguido {
  const voltear = (): void => {
    if (!espejo) return;
    for (const h of CADENA_POSTURA) { const v = rotation.get(h)?.values; if (v) for (let k = 0; k + 3 < v.length; k += 4) { v[k] = -v[k]; v[k + 2] = -v[k + 2]; } }
  };
  voltear();
  const r = erguirPostura((h) => rotation.get(h), troncoMax);
  voltear();
  return r;
}
