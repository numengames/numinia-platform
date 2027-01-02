// flujo-politica: the rules of the flowing materials (pure, tested; the drawing is flujo.ts): what a material may declare and what each tier draws.
import type { Nivel } from "./calidad.ts";

export type Flujo = { tipo: "datos" | "electricidad"; color: number; intensidad: number; paso: number; hz: number; eje: "x" | "y" | "z" };

/** The clock wraps every PERIODO_S; every frequency is a multiple of HZ_PASO, so the pattern does not jump when it does. */
export const PERIODO_S = 20;
export const HZ_PASO = 0.05;
/** No point of a surface pulses more often than this (under the 3 flashes per second of WCAG 2.3.1). */
export const HZ_MAX = 2;
/** Different marked materials drawn flowing per model file; the rest keep their own look. */
export const TOPE_POR_MODELO: Record<Nivel, number> = { A: 8, B: 4, C: 4, D: 2 };
/** `fino`: the second wobble of the electric arcs. `animado`: tier D draws the pattern still. */
export const DETALLE: Record<Nivel, { fino: boolean; animado: boolean }> = {
  A: { fino: true, animado: true }, B: { fino: false, animado: true }, C: { fino: false, animado: true }, D: { fino: false, animado: false },
};

const COLOR = { datos: 0x40d8ff, electricidad: 0xb8a0ff };
const num = (v: unknown, def: number, min: number, max: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);

/** The `flujo` custom property of a material: "datos" | "electricidad", or `{ tipo, color "#rrggbb", intensidad 0..2,
 * velocidad m/s 0..4, paso m 0.1..4, eje "x"|"y"|"z", sentido 1|-1, pausa boolean }` (object or JSON text). */
export function leerFlujo(v: unknown): Flujo | null {
  if (typeof v === "string") {
    if (v.startsWith("{")) { try { v = JSON.parse(v); } catch { return null; } } else v = { tipo: v };
  }
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || (o.tipo !== "datos" && o.tipo !== "electricidad")) return null;
  const paso = num(o.paso, 1, 0.1, 4);
  // Cap the magnitude before applying the sign. A paused pattern has no clock input.
  const rate = Math.min(HZ_MAX, Math.round(num(o.velocidad, 0.6, 0, 4) / paso / HZ_PASO) * HZ_PASO);
  return {
    tipo: o.tipo, paso, color: typeof o.color === "string" && /^#[0-9a-f]{6}$/i.test(o.color) ? parseInt(o.color.slice(1), 16) : COLOR[o.tipo],
    intensidad: num(o.intensidad, 1, 0, 2), hz: o.pausa === true || !rate ? 0 : o.sentido === -1 ? -rate : rate,
    eje: o.eje === "x" || o.eje === "z" ? o.eje : "y",
  };
}
