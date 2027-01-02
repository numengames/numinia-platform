// The gait loops must walk on the body's own line. One of the house loops (`brioso`, the brisk walk that carries the 2 m/s walk) is a captured
// walk whose pelvis leans a few degrees to one side and whose legs hang to the same side for the whole cycle, and whose hips sit a few centimetres
// off the body's line: worn on an avatar, both feet land on the same side of the hips (measured on the mannequin: the feet's mean sideways place
// against the hips −10 and −20 cm where the other loops give ±9, and the stroll ±8) and the body walks «de lado, como cojo». The lean and the
// offset are the loop's own CONSTANTS, not its gait, so they are taken out once, when the loop is first worn: the cycle's mean lean of the hips (a
// turn about the forward axis), the mean sideways offset of the hips and the legs' common mean lean are removed; the swing around those means
// (the sway that makes a gait, and the feet's track) is left as it is.
// Pure numbers on the tracks' `values` (quaternions xyzw, positions xyz; the loop's own frame: it faces +z, its left is +x). No three.js.

/** Loops whose constants are checked: the walks and the runs. */
export const MARCHAS_CENTRADAS: readonly string[] = ["andar", "brioso", "trotar", "correr"];

/** A lean smaller than this (rad, 1°) or an offset smaller than this (m) is left alone: the loop is already on the body's line. */
export const SESGO_ROLL_MIN_RAD = 0.0175, SESGO_LADO_MIN_M = 0.015;

type Pista = { values: ArrayLike<number> & { [i: number]: number } };

/** The mean lean (rad, a turn about the forward axis +z) of a bone over the loop, from where each key frame puts «up» (its sideways part, whatever the swing about the other axes). */
export function rollMedio(cuat: ArrayLike<number>): number {
  const n = Math.floor(cuat.length / 4);
  let ux = 0;
  for (let k = 0; k < n; k++) {
    const x = cuat[4 * k], y = cuat[4 * k + 1], z = cuat[4 * k + 2], w = cuat[4 * k + 3];
    ux += 2 * (x * y - w * z); // the x of the rotated (0,1,0)
  }
  return n > 0 ? Math.asin(Math.max(-1, Math.min(1, -ux / n))) : 0;
}

/** The mean sideways (x) offset of the hips over the loop (position values xyz). */
export function ladoMedio(pos: ArrayLike<number>): number {
  const n = Math.floor(pos.length / 3);
  let s = 0;
  for (let k = 0; k < n; k++) s += pos[3 * k];
  return n > 0 ? s / n : 0;
}

/** q' = Rz(−r) · q on every key frame: the lean `r` undone in the parent's frame (what hangs below follows). Measured on the house loops: this way of undoing a
 * pelvis lean leaves the feet's reach fore and aft as it was (undone in the bone's own frame it unbalanced it: 84 against 69 cm where the loop has 79 and 76). */
function girarEnZ(v: Pista["values"], r: number): void {
  const s = Math.sin(-r / 2), c = Math.cos(-r / 2);
  for (let k = 0; k + 3 < v.length; k += 4) {
    const x = v[k], y = v[k + 1], z = v[k + 2], w = v[k + 3];
    v[k] = c * x - s * y; v[k + 1] = c * y + s * x; v[k + 2] = c * z + s * w; v[k + 3] = c * w - s * z;
  }
}

export type Quitado = { caderaRad: number; ladoM: number; piernasRad: number };

/**
 * Take the constant lean of the hips, the constant sideways offset of the hips and the legs' common constant lean out of a loop (in place).
 * `rot(hueso)` / `pos(hueso)`: the track of a humanoid bone ("hips", "spine", "leftUpperLeg", "rightUpperLeg"), or undefined. The legs' common lean is taken out by
 * rolling the hips (the legs hang from them) and rolling the spine back the same amount, so the torso stays as upright as the loop had it. Returns what was removed (0 where
 * nothing was). Idempotent: a centred loop is below the thresholds and is left alone.
 */
export function centrarMarcha(rot: (hueso: string) => Pista | undefined, pos: (hueso: string) => Pista | undefined): Quitado {
  const q: Quitado = { caderaRad: 0, ladoM: 0, piernasRad: 0 };
  const cad = rot("hips"), esp = rot("spine");
  if (cad) { const r = rollMedio(cad.values); if (Math.abs(r) >= SESGO_ROLL_MIN_RAD) { girarEnZ(cad.values, r); q.caderaRad = r; } }
  const p = pos("hips");
  if (p) { const l = ladoMedio(p.values); if (Math.abs(l) >= SESGO_LADO_MIN_M) { for (let k = 0; k + 2 < p.values.length; k += 3) p.values[k] -= l; q.ladoM = l; } }
  const izq = rot("leftUpperLeg"), der = rot("rightUpperLeg");
  if (cad && esp && izq && der) {
    const r = (rollMedio(izq.values) + rollMedio(der.values)) / 2;
    if (Math.abs(r) >= SESGO_ROLL_MIN_RAD) { girarEnZ(cad.values, r); girarEnZ(esp.values, -r); q.piernasRad = r; }
  }
  return q;
}
