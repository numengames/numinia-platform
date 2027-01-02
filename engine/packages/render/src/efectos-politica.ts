// efectos-politica (EFX2): the arithmetic of two reusable view effects, pure (no DOM, no three.js): testable in Node like
// calma-politica.ts. A feature asks through the view (`view.efectos`), packages/render/src/efectos.ts draws.
//  - VIEW SHAKE: four sizes, each its own PATTERN, not the same pattern scaled. It moves the WORLD view (the camera), never
//    the page's own interface (HUD, map, bars are DOM and stay still). Render-only: nothing here touches the simulation.
//  - HIT MARK: the lifetime of the mark put at a hit point: a crisp shape on a dark backing, a ring across it and sparks.
// Both are off or reduced by rule, never by setting: no shake in a headset or with «reduce motion»; with «reduce motion» the
// mark only fades (it does not grow and throws no sparks).

export type TamanoSacudida = "pequena" | "mediana" | "grande" | "continua";
export type FuerzaGolpe = "normal" | "fuerte";
export const TAMANOS_SACUDIDA: readonly TamanoSacudida[] = ["pequena", "mediana", "grande", "continua"];
export const FUERZAS_GOLPE: readonly FuerzaGolpe[] = ["normal", "fuerte"];

/** How a shake looks: how long (s), the biggest swing on each axis (`dy` up, `dx` sideways, both in metres at the camera; `roll` in
 * radians), the pace of the wobble (Hz) and how it starts/ends. Small = vertical only; medium adds sideways; large adds a little
 * roll; continuous (a rumbling floor) is almost only vertical, low and long, with a short rise and a fall at the end. */
export type PerfilSacudida = { dur: number; dy: number; dx: number; roll: number; hz: number; subida: number; sostiene: number };
export const SACUDIDAS: Readonly<Record<TamanoSacudida, PerfilSacudida>> = {
  pequena:  { dur: 0.18, dy: 0.040, dx: 0,     roll: 0,     hz: 30, subida: 0,    sostiene: 0 },
  mediana:  { dur: 0.30, dy: 0.070, dx: 0.050, roll: 0,     hz: 26, subida: 0,    sostiene: 0 },
  grande:   { dur: 0.46, dy: 0.120, dx: 0.090, roll: 0.012, hz: 22, subida: 0,    sostiene: 0 },
  continua: { dur: 2.2,  dy: 0.050, dx: 0.008, roll: 0,     hz: 15, subida: 0.12, sostiene: 0.7 },
};
/** A shake is never bigger than this on any axis (a guard for tests and for a feature that scales it): m, m, rad. */
export const SACUDIDA_TOPE = { dy: 0.16, dx: 0.12, roll: 0.02 } as const;
/** The same offset also turns the camera (rad per metre of offset): a camera a few metres from what it looks at needs the turn for a centimetre
 * to be seen at all (the look-at point moves more than the camera does). */
export const SACUDIDA_ANGULO_POR_M = 0.35;

export type Sacudida = { dx: number; dy: number; roll: number };
/** A small integer hash → [0, 2π): the phase of one axis of one shake, from the seed. Same seed, same shake. */
const fase = (semilla: number, eje: number): number => {
  let h = (Math.imul(semilla | 0, 0x9e3779b1) ^ Math.imul(eje + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296 * Math.PI * 2;
};
/** Pleasant randomness without a random source: two sines at unrelated paces (never a clean spiral), in [-1, 1]. */
const ruido = (t: number, hz: number, semilla: number, eje: number): number =>
  0.65 * Math.sin(2 * Math.PI * hz * t + fase(semilla, eje)) + 0.35 * Math.sin(2 * Math.PI * hz * 1.73 * t + fase(semilla, eje + 7));

/** The strength 0..1 of a shake of size `tam` at `t` seconds: strong first and decaying (a quadratic) for the short ones; the
 * continuous one rises quickly, holds, then falls. Exactly 0 from `dur` on (and before the start). */
export function envolvente(tam: TamanoSacudida, t: number): number {
  const p = SACUDIDAS[tam];
  if (!(t >= 0) || t >= p.dur) return 0;
  if (p.sostiene <= 0) { const k = 1 - t / p.dur; return k * k; }
  if (t < p.subida) return t / p.subida;
  const fin = p.dur * p.sostiene;
  if (t <= fin) return 1;
  const k = (p.dur - t) / (p.dur - fin);
  return k * k;
}

/** Where the view is shaken to at `t` seconds into a shake: sideways and up (m, in the camera's own frame) and roll (rad). Writes
 * into `fuera` (no allocation per frame) and returns it. Exactly zero on every axis once the shake is over. */
export function sacudida(tam: TamanoSacudida, t: number, semilla = 0, fuera: Sacudida = { dx: 0, dy: 0, roll: 0 }): Sacudida {
  const p = SACUDIDAS[tam], e = envolvente(tam, t);
  if (e === 0) { fuera.dx = 0; fuera.dy = 0; fuera.roll = 0; return fuera; }
  fuera.dy = p.dy * e * ruido(t, p.hz, semilla, 0);
  fuera.dx = p.dx > 0 ? p.dx * e * ruido(t, p.hz * 0.8, semilla, 1) : 0;
  fuera.roll = p.roll > 0 ? p.roll * e * ruido(t, p.hz * 0.6, semilla, 2) : 0;
  return fuera;
}
/** How strong a shake still is (peak × envelope): a new request replaces the one playing only when it is at least this strong. */
export const fuerzaDeSacudida = (tam: TamanoSacudida, t: number): number => SACUDIDAS[tam].dy * envolvente(tam, t);
/** Field of view factor: the same shake reads the same at any zoom (a narrow lens shows more of every centimetre). */
export const escalaPorFov = (fovDeg: number): number => (Number.isFinite(fovDeg) && fovDeg > 0 && fovDeg < 170 ? Math.tan((fovDeg * Math.PI) / 360) / Math.tan(Math.PI / 6) : 1);

/** Should a shake play at all? Never inside a headset, never with «reduce motion»: a rule, not a setting. */
export const puedeSacudir = (enXR: boolean, reducido: boolean): boolean => !enXR && !reducido;

// ---- hit mark ----
/** The mark's timeline (ms). Normal: grows in 60 ms, gone at 220 ms. Strong: grows in 60 ms, gone at 320 ms, a bigger shape and more sparks. */
export type PerfilMarca = { crece: number; dura: number; escala: number; chispas: number };
export const MARCAS: Readonly<Record<FuerzaGolpe, PerfilMarca>> = {
  normal: { crece: 60, dura: 220, escala: 1, chispas: 6 },
  fuerte: { crece: 60, dura: 320, escala: 1.5, chispas: 10 },
};
/** How many marks may be alive at once (the pool); the oldest is reused when all are busy. */
export const MARCAS_MAX = 8;
/** The mark sits this far (m) in front of the hit point, towards the viewer, so it never sinks into the thing it marks. */
export const MARCA_ADELANTE_M = 0.15;

export type EstadoMarca = { viva: boolean; escala: number; opacidad: number; chispas: number };
/** The mark `edadMs` after the hit. `escala` grows with an ease-out to 1 over `crece` then holds; `opacidad` is 1 for the first 60 % and
 * then fades to 0 at `dura`; `chispas` 0..1 is how far the sparks have flown (ease-out; they fade with the mark). With `reducido`
 * the mark does not grow and throws no sparks (`chispas` = 0): it shows at full size and only fades over the same time. */
export function marca(fuerza: FuerzaGolpe, edadMs: number, reducido = false, fuera: EstadoMarca = { viva: false, escala: 0, opacidad: 0, chispas: 0 }): EstadoMarca {
  const m = MARCAS[fuerza];
  if (!(edadMs >= 0) || edadMs >= m.dura) { fuera.viva = false; fuera.escala = 0; fuera.opacidad = 0; fuera.chispas = 0; return fuera; }
  const k = edadMs / m.dura, c = Math.min(1, edadMs / m.crece);
  fuera.viva = true;
  fuera.escala = reducido ? m.escala : m.escala * (1 - (1 - c) * (1 - c) * (1 - c));
  fuera.opacidad = reducido ? 1 - k : k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
  fuera.chispas = reducido ? 0 : 1 - (1 - k) * (1 - k);
  return fuera;
}
/** The direction (radians, in the mark's plane) and the reach (relative, 0.6..1) of spark `i` of `n`: a golden-angle fan, so it never
 * lines up, with a little variation of reach that is the same every time. */
export function chispa(i: number, n: number, semilla = 0): { angulo: number; alcance: number } {
  const a = ((i * 2.399963229728653 + fase(semilla, 3)) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const m = Math.max(1, n | 0);
  return { angulo: a, alcance: 0.6 + 0.4 * (((i * 7 + 3) % m) / (m > 1 ? m - 1 : 1)) };
}
