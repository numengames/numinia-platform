// figuras-medidas: the numbers and the two pure rules of a standing figure (figuras.ts draws it; kept apart so a test reads them without three.js).
/** Arms down from the T-pose (rad); the lean back of a blow (rad at its peak) and how long it lasts (s). */
export const BRAZOS_RAD = 1.25, GOLPE_RAD = 0.2, GOLPE_S = 0.4;
/** The top of the head over the head bone, as a share of the head bone's height (a person's crown is about 8 % above the bone). */
export const CORONA = 1.08;
/** Scale that makes a model whose head bone stands `cabeza` m over its feet reach `alto` m at the crown (pure). */
export const escalaPara = (cabeza: number, alto: number): number => (cabeza > 0.2 && alto > 0 ? alto / (cabeza * CORONA) : 1);
/** The lean back (rad) with `restante` seconds of a blow left: 0 → peak → 0, and 0 when nothing is left (pure). */
export const inclinacion = (restante: number): number => (restante > 0 ? GOLPE_RAD * Math.sin(Math.PI * (1 - Math.min(1, restante / GOLPE_S))) : 0);
