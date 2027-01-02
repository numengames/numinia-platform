// dardos-medidas: the darts' numbers a page needs before any board is drawn (no three.js), so the first load does not carry
// the boards' code (dardos.ts, fetched by dardos-vista.ts with the first board). dardos.ts re-exports them.

/** The boards in the plaza are this many times their real size (a 0.45 m board is a speck from the camera). */
export const ESCALA_PLAZA = 2.4;
/** One full fill of the power bar (s); it then empties at the same pace and fills again. */
export const CICLO_S = 1.1;
/** The power bar: 0 → 1 in CICLO_S, then back to 0, and again (timing matters: IDEAL is marked). */
export const potenciaDe = (s: number): number => { const t = (s / CICLO_S) % 2; return t <= 1 ? t : 2 - t; };
