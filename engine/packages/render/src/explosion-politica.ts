// explosion-politica (EFX4): the arithmetic of the explosion effect, pure (no DOM, no three.js): testable in Node like
// efectos-politica.ts. A feature asks through the view (`view.efectos.explosion`), packages/render/src/explosion.ts draws.
//
// An explosion has four beats (crisp shapes with a dark edge, never only glow, so it reads on light and dark backgrounds):
//   1. FLASH      0–80 ms     instant, much bigger than the blast, dark ring and rays
//   2. FIREBALL   50–300 ms   bursts from the centre and keeps burning (shrinks) until 1.0 s
//   3. SMOKE      300–1000 ms black smoke takes over and rises
//   4. GONE       1.0–1.5 s   everything fades over half a second
// On the ground it throws a shock ring along the floor and chunks that jump; in the air a ring in the view's plane instead.
// It is drawn BEHIND bodies (it is pushed back from the viewer and never writes depth), so nobody is hidden.
// Off or reduced by rule, never by setting: with «reduce motion» there is no flash, no ring, no chunks, no shake — the fireball
// stands still at full size and only fades (shorter); in a headset the view is never shaken (the shake path already refuses).

export type SitioExplosion = "suelo" | "aire";
export type NivelExplosion = "A" | "B" | "C" | "D";

/** The beats' times (ms). `FIN_MS` is when everything is gone. */
export const TIEMPOS = { flash: 80, fuegoDesde: 50, fuegoCrece: 300, humoDesde: 300, humoHasta: 1000, desvanece: 500, fin: 1500, anilloSuelo: 520, anilloAire: 420, trozos: 700 } as const;
/** With «reduce motion»: how long the still fireball shows at full size, and when it is gone (it only fades, 60 % opaque then out). */
export const REDUCIDO_FIN_MS = 600;
/** How many explosions may be alive at once (the pool); the oldest is reused when all are busy. */
export const EXPLOSIONES_MAX = 4;
/** Metres per «unit» of the prototype's drawing (1 px of the workshop card = 4 cm), at size 1. */
export const METROS_POR_UNIDAD = 0.04;
/** The size multiplier a caller may ask for (1 = a barrel); out of range is clamped, not refused. */
export const TAMANO_MIN = 0.5, TAMANO_MAX = 3;
/** Pieces per tier: lower tiers draw fewer blobs, no highlights and no chunks on the lowest (a phone stays cool). */
export type PerfilNivel = { fuego: number; humo: number; trozos: number; brillo: boolean };
export const PERFILES: Readonly<Record<NivelExplosion, PerfilNivel>> = {
  A: { fuego: 8, humo: 9, trozos: 9, brillo: true },
  B: { fuego: 6, humo: 6, trozos: 6, brillo: false },
  C: { fuego: 4, humo: 4, trozos: 4, brillo: false },
  D: { fuego: 3, humo: 3, trozos: 0, brillo: false },
};
export const perfilDeNivel = (nivel: unknown): PerfilNivel => PERFILES[(nivel === "A" || nivel === "B" || nivel === "C" || nivel === "D" ? nivel : "A") as NivelExplosion];
/** The most pieces any tier draws (what one pooled explosion is built with). */
export const PIEZAS_MAX = { fuego: 8, humo: 9, trozos: 9 } as const;

export const tamanoValido = (t: unknown): number => { const n = Number(t); return Number.isFinite(n) ? Math.max(TAMANO_MIN, Math.min(TAMANO_MAX, n)) : 1; };
export const sitioValido = (s: unknown): SitioExplosion => (s === "aire" ? "aire" : "suelo");

/** Where the view shakes for people near: the distance (m) within which a medium shake plays; twice that a small one; beyond it none.
 * It scales with the explosion's size (a bigger blast is felt from further), within 6 – 36 m. */
export const SACUDIDA_CERCA_M = 12;
export const alcanceDeSacudida = (tamano: number): number => Math.max(6, Math.min(36, SACUDIDA_CERCA_M * tamanoValido(tamano)));
/** The shake size for someone `d` metres from the blast (the only shake path is EFX2's `sacudir`; this only picks the size, or none). A
 * negative or non-finite distance (the page does not know where it stands) never shakes: it cannot say it is near. */
export function sacudidaPorDistancia(d: number, tamano = 1): "mediana" | "pequena" | null {
  if (!(Number.isFinite(d) && d >= 0)) return null;
  const cerca = alcanceDeSacudida(tamano);
  return d <= cerca ? "mediana" : d <= cerca * 2 ? "pequena" : null;
}

/** A small integer hash → [0, 1): the variation of piece `i` of an explosion from its integer seed. No `Math.random`: the same seed
 * gives the same explosion, so tests are stable and every page that draws the same one draws it alike. */
export function azar(semilla: number, i: number): number {
  let h = (Math.imul(semilla | 0, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export type EstadoExplosion = {
  viva: boolean;
  /** Everything's opacity: 1 until 1.0 s (or the reduced hold), then fading to 0 at the end. */
  alfa: number;
  /** The flash: 0 when it is not drawn; else its size in drawing units (70 → 102 over 80 ms). */
  flash: number;
  /** The fireball: `k` = how far it has burst (0..1, linear in time; the drawing eases it with a square root), `m` = its life left (1 → 0 from 300 ms to 1 s); `activo` false = not drawn. */
  fuegoActivo: boolean; fuegoK: number; fuegoM: number;
  /** The smoke: `activo`, `k` 0..1 (grows and rises over 0.9 s). */
  humoActivo: boolean; humoK: number;
  /** The ring: `activo`, `k` 0..1 along its life; its opacity is `1 - k` (the ground wave 520 ms, the air ring 420 ms). */
  anilloActivo: boolean; anilloK: number;
  /** The chunks: `activo` and their time in seconds (they fly 700 ms). */
  trozosActivo: boolean; trozosS: number;
};
export const estadoNuevo = (): EstadoExplosion => ({ viva: false, alfa: 0, flash: 0, fuegoActivo: false, fuegoK: 0, fuegoM: 0, humoActivo: false, humoK: 0, anilloActivo: false, anilloK: 0, trozosActivo: false, trozosS: 0 });

const apagar = (f: EstadoExplosion): EstadoExplosion => {
  f.viva = false; f.alfa = 0; f.flash = 0; f.fuegoActivo = false; f.fuegoK = 0; f.fuegoM = 0; f.humoActivo = false; f.humoK = 0; f.anilloActivo = false; f.anilloK = 0; f.trozosActivo = false; f.trozosS = 0;
  return f;
};

/** The explosion `edadMs` after it started: which beats are on and how far along. Writes into `fuera` (no allocation per frame).
 * With `reducido`: only the fireball, at full size and still, then a fade (REDUCIDO_FIN_MS) — no flash, ring, smoke or chunks. */
export function explosion(sitio: SitioExplosion, edadMs: number, reducido = false, fuera: EstadoExplosion = estadoNuevo()): EstadoExplosion {
  const T = TIEMPOS;
  const fin = reducido ? REDUCIDO_FIN_MS : T.fin;
  if (!(edadMs >= 0) || edadMs >= fin) return apagar(fuera);
  apagar(fuera); fuera.viva = true;
  if (reducido) {
    const k = edadMs / fin;
    fuera.alfa = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    fuera.fuegoActivo = true; fuera.fuegoK = 1; fuera.fuegoM = 1;
    return fuera;
  }
  fuera.alfa = edadMs > T.humoHasta ? Math.max(0, 1 - (edadMs - T.humoHasta) / T.desvanece) : 1;
  if (edadMs < T.flash) fuera.flash = 70 + edadMs * 0.4;
  if (edadMs > T.fuegoDesde && edadMs < T.humoHasta) {
    const c = edadMs < T.fuegoCrece ? (edadMs - T.fuegoDesde) / (T.fuegoCrece - T.fuegoDesde) : 1;
    fuera.fuegoActivo = true; fuera.fuegoK = c;
    fuera.fuegoM = edadMs > T.fuegoCrece ? Math.max(0, 1 - (edadMs - T.fuegoCrece) / (T.humoHasta - T.fuegoCrece)) : 1;
  }
  if (edadMs > T.humoDesde) { fuera.humoActivo = true; fuera.humoK = Math.min(1, (edadMs - T.humoDesde) / (T.humoHasta - T.humoDesde + 200)); }
  const anillo = sitio === "suelo" ? T.anilloSuelo : T.anilloAire;
  if (edadMs < anillo) { fuera.anilloActivo = true; fuera.anilloK = edadMs / anillo; }
  if (edadMs < T.trozos) { fuera.trozosActivo = true; fuera.trozosS = edadMs / 1000; }   // on the ground they jump up; in the air they fly every way
  return fuera;
}
