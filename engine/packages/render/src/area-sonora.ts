// area-sonora: how loud a sound with its own area is where somebody stands, pure (no three.js, no DOM, no audio) so it is tested alone.
// The shapes match AI bubbles, but ear positions need neither walking tolerance nor chest offsets. Sound adds attenuation on
// top of «inside or outside». Outside the shape there is silence, so a cylinder one storey high is not heard on the storey above.
//  - uniforme: the same volume everywhere inside and no direction; only the soft edge lowers it.
//  - espacial: it also comes from where the source is (the panner gives the direction, medios.ts) and falls from `inicio` to the edge.
import { colocacion, type Punto } from "./burbujas-politica.ts";

export type FormaArea = "esfera" | "cupula" | "cilindro";
/** `altura` (m): only the cylinder uses it. `inicio`: share of the radius (0-1) at which the volume starts to fall, only `espacial`.
 * `borde` (m): width of the soft edge, inside the shape; 0 = it stops dead at the edge. */
export type AreaSonora = { forma: FormaArea; altura: number; escucha: "espacial" | "uniforme"; inicio: number; borde: number };

/** What the page's `want` carries for a sound with its own area (features/objetos/client.ts writes it, vista/carga-medios.ts reads it). */
export type ConArea = { area?: AreaSonora };

/** Height of a person's ears over their feet (m): who is inside is decided by the person, never by a camera behind them. */
export const OIDO_M = 1.6;

/** Old worlds may have saved scales beyond the editor's range. */
export const RADIO_SONIDO_MAX = 50;
export const radioDeSonido = (scale: number): number => Math.min(RADIO_SONIDO_MAX, Math.max(0.05, Number.isFinite(scale) ? scale : 0.05));

const acotar01 = (x: number): number => Math.max(0, Math.min(1, x));

/** The soft edge that fits: never wider than what leaves full volume somewhere inside. */
export function bordeUtil(a: AreaSonora, radio: number): number {
  const cabe = a.forma === "cilindro" ? Math.min(radio, a.altura / 2) : radio;
  return Math.max(0, Math.min(a.borde, cabe));
}

/** 0-1: the volume at the ears `p` of a sound at `centro` with radius `radio`. A broken number is silence, never NaN.
 * The floor of a dome or a cylinder has no soft edge (people stand on it); its walls and its top do. */
export function nivelEnArea(a: AreaSonora, radio: number, centro: Punto, p: Punto): number {
  const dx = p.x - centro.x, dy = p.y - centro.y, dz = p.z - centro.z;
  if (!(radio > 0) || !Number.isFinite(radio) || (a.forma !== "esfera" && dy < 0)) return 0;
  const d = a.forma === "cilindro" ? Math.hypot(dx, dz) : Math.hypot(dx, dy, dz);
  const hondo = a.forma === "cilindro" ? Math.min(radio - d, a.altura - dy) : radio - d;   // metres from the ears to the nearest edge
  if (!(hondo >= 0)) return 0;
  const borde = bordeUtil(a, radio), t = borde > 0 ? acotar01(hondo / borde) : 1;
  let v = t * t * (3 - 2 * t);
  if (a.escucha === "espacial") {
    const desde = acotar01(a.inicio) * radio;
    if (d > desde) v *= acotar01((radio - d) / (radio - desde));
  }
  return Number.isFinite(v) ? v : 0;
}

/** Where the unit shape goes (its centre over the source, m) and its size, to draw exactly what is heard. */
export function dibujoDeArea(a: AreaSonora, radio: number): { dy: number; sx: number; sy: number; sz: number } {
  if (a.forma === "cilindro") return { dy: a.altura / 2, sx: radio, sy: a.altura, sz: radio };
  return { ...colocacion(a.forma, radio), dy: 0 };
}
