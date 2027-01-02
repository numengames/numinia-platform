// avatares-nado — the surface swim: front crawl while moving, treading water at rest. Pure numbers (no three.js); avatares-postura.ts puts them
// on the body, so it stays in the late half. Render only: the simulation alone decides who swims and where the feet are.
import type { Miembro, Dir } from "./avatares-postura.ts";

/** Seconds from standing to the full swim pose and back (the water entry and exit). */
export const NADO_FUNDIDO_S = 0.5;
/** Seconds of one treading cycle and of one float bob. */
export const CICLO_REPOSO_S = 2.2;
/** How far a resting body bobs above and below its floating height, for a 0.9 m hip (m). */
export const BOYA_M = 0.025;
/** Largest roll of the chest along the stroke (rad). */
export const ALABEO_RAD = 0.3;

const TAU = 2 * Math.PI;
const mezcla = (a: number, b: number, k: number): number => a + (b - a) * k;

/** Where the arm is in its turn (rad): the pull under the body takes longer than the recovery over the water. */
export const anguloBrazada = (f: number): number => TAU * f - 0.35 * (1 - Math.cos(TAU * f));

/** One side. `ciclo` = this arm's place in the stroke, `reposo` = the treading clock, `otro` = true for the second leg (half a treading cycle
 * apart), `a` = 0 at rest .. 1 swimming. */
export function ladoNado(ciclo: number, reposo: number, otro: boolean, a: number, apoyo = 0): Miembro {
  // Ease the endpoints so the first push and the return to treading do not jerk the elbows.
  a = Math.max(0, Math.min(1, a));
  a = a*a*(3-2*a);
  const t = TAU * reposo, tp = t + (otro ? Math.PI : 0);
  // When the bed supports the feet the hands still balance, but the knees stop cycling.
  const sin = Math.sin(tp) * (1 - apoyo), cos = Math.cos(tp) * (1 - apoyo);
  // overhead, pull under the chest (z+), back over the water (z-) with the elbow high and out
  const th = anguloBrazada(ciclo), s = Math.sin(th), alto = Math.max(0, -s);
  const brazada: Dir = [0.25 + 0.45 * alto, Math.cos(th), s * 0.8];
  const codo: Dir = [brazada[0] * 0.5, brazada[1], brazada[2] + 0.2 + 0.7 * alto];
  // treading: both hands sweep out and in just under the chest; the legs turn one after the other
  const quieto: Dir = [0.8 + 0.18 * Math.sin(t), -0.3, 0.45 + 0.2 * Math.cos(t)];
  const quietoCodo: Dir = [0.4 - 0.25 * Math.sin(t), -0.3, quieto[2] + 0.2];
  const junta = (q: Dir, n: Dir): Dir => [mezcla(q[0], n[0], a), mezcla(q[1], n[1], a), mezcla(q[2], n[2], a)];
  const patada = 0.3 * Math.sin(3 * TAU * ciclo); // six beats a cycle; the shin follows the thigh
  return {
    brazo: junta(quieto, brazada), antebrazo: junta(quietoCodo, codo),
    muslo: junta([0.28 + 0.1 * cos, -1, 0.35 + 0.25 * sin], [0.1, -1, patada]),
    pierna: junta([0.1 + 0.2 * sin, -1, -0.35 + 0.25 * cos], [0.05, -1, 0.3 * Math.sin(3 * TAU * ciclo - 0.8) - 0.15]),
  };
}

/** The chest's roll about the spine (rad, about +Y): the shoulder that pulls goes down, the one that recovers comes up. */
export const alabeoNado = (fase: number, a: number): number => -ALABEO_RAD * a * Math.sin(anguloBrazada(fase));

/** The float bob (m) of a body with this hip height: full at rest, gone once it swims flat. */
export const boyaNado = (reposo: number, a: number, cadera: number): number => BOYA_M * (cadera / 0.9) * (1 - a) * Math.sin(TAU * reposo);
