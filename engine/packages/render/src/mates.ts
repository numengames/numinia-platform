// Small CPU maths shared by the drawing code: the easing curve, the clamp and the degree wrap, each written once.

/** The easing curve `t²(3 − 2t)`. No clamp: the caller brings `t` within 0…1. */
export const suave = (t: number): number => t * t * (3 - 2 * t);

/** Smoothstep: 0 up to `a`, 1 from `b` on, eased in between. */
export const escalon = (a: number, b: number, x: number): number => suave(Math.min(1, Math.max(0, (x - a) / (b - a))));

/** `v` kept within `a`…`b`. A `v` that is not a number stays as it is. */
export const acotar = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** An angle in degrees brought to −180…180 (+180 becomes −180). */
export const envolverGrados = (g: number): number => ((((g + 180) % 360) + 360) % 360) - 180;
