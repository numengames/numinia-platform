// What the VR text panels are drawn on: a canvas on a plane, and the wrapping of words into its lines.
import { crearCartel } from "./lienzo-cartel.ts";

/** Words into lines of at most `max` characters (no word is cut unless it alone is longer). */
export function envolver(texto: string, max: number): string[] {
  const out: string[] = [];
  let l = "";
  for (const w of texto.split(/\s+/).filter(Boolean)) {
    if (!l) l = w;
    else if (l.length + 1 + w.length <= max) l += " " + w;
    else { out.push(l); l = w; }
    while (l.length > max) { out.push(l.slice(0, max)); l = l.slice(max); }
  }
  if (l) out.push(l);
  return out;
}

/** A canvas on a plane (text panels). */
export function lienzo(w: number, hgt: number, ancho: number) {
  const { lienzo: c, textura: tex, malla } = crearCartel(w, hgt, ancho, (ancho * hgt) / w, { transparent: true, depthWrite: false });
  const g = c.getContext("2d")!;
  malla.renderOrder = 20;
  return { c, g, tex, malla };
}
