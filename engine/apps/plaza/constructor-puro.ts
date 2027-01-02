// The builder's small stateless rules: angles, rounding, the snaps of grab mode and a few words.
// Tested in test/constructor-puro.test.ts.
import { tx } from "../../packages/feature/src/idioma.ts";
import type { Obj, Punto } from "./constructor-tipos.ts";

export const envolver = (g: number) => ((((g + 180) % 360) + 360) % 360) - 180;
export const redondear = (v: number, paso: number) => Number((Math.round(v / paso) * paso).toFixed(2));
export const esEntrada = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
export const nombreDe = (o: Obj) => String(o.nombre ?? "") || tx("(decor)", "(decorado)");
export const fmt = (v: unknown) => String(Math.round(Number(v) * 100) / 100);
export const no = (why: string): string => tx(`Not done: ${why}`, `No: ${why}`);
/** A point snapped on the ground grid (`paso` 0 = free: only rounded to the centimetre); the height is never snapped. */
export const enRejilla = (p: Punto, paso: number): Punto =>
  ({ x: redondear(p.x, paso || 0.01), y: redondear(p.y, 0.01), z: redondear(p.z, paso || 0.01) });
/** The turn of a held thing after `grados` more (`paso` 0 = free), kept within -180..180. */
export const giroConPaso = (ry: number, grados: number, paso: number): number =>
  envolver(paso ? Math.round((ry + grados) / paso) * paso : ry + grados);
/** One axis of a held thing's size after the wheel: in tenths (at least 0.1) unless free, always within 0.05..50. */
export const escalaCogida = (v: number, factor: number, libre: boolean): number =>
  Math.min(50, Math.max(0.05, libre ? v * factor : Math.max(0.1, redondear(v * factor, 0.1))));
