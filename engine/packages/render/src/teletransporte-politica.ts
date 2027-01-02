// teletransporte-politica (N16, look EFX3): the timing of a trip as plain numbers (no three.js), so the tests see exactly
// what the view draws. Two audiences, one clock:
//   · OTHERS see the person's body narrow to a vertical line as it leaves (SALE_S), a crisp column and a ring on the ground;
//     at the other end the reverse (LLEGA_S). The server's two moments (`sale`, `llega`) are DESMATERIALIZAR_TICKS apart.
//   · THE TRAVELLER sees a blink to dark (PARPADEO_SALE_S out, held while the server moves them, PARPADEO_VUELTA_S back):
//     the camera never glides across the world, and in a headset it is the same comfort blink.
// «Reduce motion»: no narrowing, no growing column, no sparks: the column and the ring only fade, the body is cut.
import type { Nivel } from "./calidad.ts";
import { acotar, suave as curva } from "./mates.ts";
import { TINTA, TURQUESA, VERDEMAR } from "./paleta.ts";

/** Leaves in 180 ms, arrives in 220 ms (the body's narrowing / growing). */
export const SALE_S = 0.18, LLEGA_S = 0.22;
/** The traveller's blink: out 120 ms, back 200 ms. */
export const PARPADEO_SALE_S = 0.12, PARPADEO_VUELTA_S = 0.2;
/** The whole trip, from `sale` to the end of the arrival, never takes longer than this (s). */
export const TOTAL_MAX_S = 1;
/** The body at the narrowest: a vertical line (x/z scale, y scale). Back to exactly 1 at the end of the arrival. */
export const LINEA_XZ = 0.08, LINEA_Y = 1.15;
/** The column rises in this long (s), and the ring on the ground spreads and fades in ANILLO_S. */
export const COLUMNA_SUBE_S = 0.12, ANILLO_S = 0.42;
/** The column fades this long after the body is gone / has arrived (s). */
export const COLUMNA_SALE_FUNDE_S = 0.16, COLUMNA_LLEGA_FUNDE_S = 0.2;
/** Lights at once, by tier (a column + a ring + sparks ≈ 4 draw calls for under half a second); D draws none. */
export const LUCES_MAX: Record<Nivel, number> = { A: 6, B: 3, C: 3, D: 0 };
/** Sparks per light, by tier (one instanced draw call). */
export const CHISPAS: Record<Nivel, number> = { A: 10, B: 5, C: 6, D: 0 };
/** House colours (turquoise / sea green) and the crisp ones: the dark edge and the cream core. */
export { TURQUESA, VERDEMAR };
export const CREMA = 0xfff8ec, OSCURO = TINTA;
/** A body hidden for the server's gap never stays hidden longer than this (s), whatever happens to the second moment. */
export const OCULTO_MAX_S = 3;

const clamp01 = (x: number) => acotar(x, 0, 1);
export const suave = (a: number, b: number, x: number): number => curva(clamp01((x - a) / (b - a)));
const entra = (x: number) => 1 - (1 - clamp01(x)) ** 3;   // fast first, slow at the end
const sale = (x: number) => clamp01(x) ** 3;                // slow first, fast at the end

/** One person's trip as the view keeps it: when they left (clock, s; -Infinity = never seen leaving) and when they arrived (null = not yet). */
export type Ciclo = { sale: number; llega: number | null };
/** What the view does with a body: x/z scale, y scale, whether it is drawn at all, and `fin`: the cycle is over, forget it. */
export type Cuerpo = { sx: number; sy: number; visible: boolean; fin: boolean };

const ENTERO: Cuerpo = { sx: 1, sy: 1, visible: true, fin: true };
const EN_CURSO: Cuerpo = { sx: 1, sy: 1, visible: true, fin: false };
const OCULTO: Cuerpo = { sx: 0, sy: 0, visible: false, fin: false };
const linea = (s: number): number => 1 - (1 - LINEA_XZ) * s;
const alto = (s: number): number => 1 + (LINEA_Y - 1) * s;

/** Someone else's body at time `ahora`: whole, narrowing, hidden, growing, whole again. */
export function cuerpoAjeno(c: Ciclo, ahora: number, reducido: boolean): Cuerpo {
  if (c.llega !== null && ahora >= c.llega) {
    const u = ahora - c.llega;
    if (u >= LLEGA_S) return ENTERO;
    if (reducido) return EN_CURSO;
    const s = 1 - entra(u / LLEGA_S);                          // 1 = still the line, 0 = whole
    return { sx: linea(s), sy: alto(s), visible: true, fin: false };
  }
  const u = ahora - c.sale;
  if (u < 0) return EN_CURSO;
  if (u < SALE_S) {
    if (reducido) return EN_CURSO;
    const s = sale(u / SALE_S);
    return { sx: linea(s), sy: alto(s), visible: true, fin: false };
  }
  if (c.llega === null && u >= OCULTO_MAX_S) return ENTERO;     // the arrival never came: show them where the server says they are
  return OCULTO;
}

/** Your own body: drawn until the blink is dark, hidden while the server moves you, there again at the arrival. */
export function cuerpoPropio(c: Ciclo, ahora: number): Cuerpo {
  if (c.llega !== null && ahora >= c.llega) return ahora - c.llega >= PARPADEO_VUELTA_S ? ENTERO : EN_CURSO;
  const u = ahora - c.sale;
  if (u < PARPADEO_SALE_S) return EN_CURSO;
  if (c.llega === null && u >= OCULTO_MAX_S) return ENTERO;
  return OCULTO;
}

/** How dark the traveller's view is at `ahora` (0 = clear, 1 = black): out, held, back. It may arrive before the blink reached black: the way back starts from where it was. */
export function parpadeo(c: Ciclo, ahora: number): number {
  const fuera = (u: number) => clamp01(u / PARPADEO_SALE_S);
  if (c.llega !== null && ahora >= c.llega) {
    const u = ahora - c.llega;
    return u >= PARPADEO_VUELTA_S ? 0 : suave(0, 1, fuera(c.llega - c.sale)) * (1 - suave(0, 1, u / PARPADEO_VUELTA_S));
  }
  const u = ahora - c.sale;
  if (u < 0) return 0;
  if (c.llega === null && u >= OCULTO_MAX_S) return 0;
  return suave(0, 1, fuera(u));
}

/** The column's height, width and opacity (fractions of the full ones) `t` seconds after its light began; `tipo` = where it stands. */
export function columna(t: number, tipo: "sale" | "llega", reducido: boolean): { alto: number; ancho: number; alfa: number } {
  const dura = tipo === "sale" ? SALE_S + COLUMNA_SALE_FUNDE_S : LLEGA_S + COLUMNA_LLEGA_FUNDE_S;
  if (t < 0 || t >= dura) return { alto: 0, ancho: 0, alfa: 0 };
  const funde = 1 - suave(dura - 0.16, dura, t);
  if (reducido) return { alto: 1, ancho: 1, alfa: suave(0, 0.1, t) * funde };   // no growing, no narrowing: only the fade
  const cierra = tipo === "sale" ? sale((t - SALE_S) / COLUMNA_SALE_FUNDE_S) : 0; // at the leaving end the column narrows as it fades
  return { alto: entra(t / COLUMNA_SUBE_S), ancho: 1 - 0.9 * cierra, alfa: funde };
}
/** The ring on the ground: radius as a fraction of the full one (spreads from 0.4), opacity (gone at the end). */
export function anillo(t: number, reducido: boolean): { radio: number; alfa: number } {
  if (t < 0 || t >= ANILLO_S) return { radio: 0, alfa: 0 };
  const u = t / ANILLO_S;
  return reducido ? { radio: 1, alfa: suave(0, 0.2, u) * (1 - suave(0.5, 1, u)) } : { radio: 0.4 + 0.6 * entra(u), alfa: 1 - suave(0.3, 1, u) };
}
/** How long a light lasts from its start (s): the longest of its column and its ring. */
export const luzDura = (tipo: "sale" | "llega"): number => Math.max(ANILLO_S, tipo === "sale" ? SALE_S + COLUMNA_SALE_FUNDE_S : LLEGA_S + COLUMNA_LLEGA_FUNDE_S);

/** The variant as the wire says it, kept in 0..2 (the server still sends one; the look no longer depends on it). */
export const varianteDe = (v: unknown): 0 | 1 | 2 => { const n = Number(v); return n === 1 || n === 2 ? n : 0; };
