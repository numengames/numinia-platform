// The two DOM helpers the map's parts share: a canvas that follows its CSS size, and a button.
import { boton as botonPagina } from "./piezas.ts";

/** A canvas whose backing store follows its CSS size and the device pixel ratio (capped at 2: cool phones). */
export function lienzo(c: HTMLCanvasElement): { g: CanvasRenderingContext2D; ancho: number; alto: number; ajustar(): boolean } {
  const g = c.getContext("2d")!;
  const l = {
    g, ancho: 0, alto: 0,
    ajustar(): boolean {
      const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight);
      if (w === l.ancho && h === l.alto && c.width === Math.round(w * dpr)) return false;
      l.ancho = w; l.alto = h; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    },
  };
  return l;
}

/** A short primary action with the full destination in its spoken name and tooltip. */
export const boton = (texto: string, etiqueta: string): HTMLButtonElement => {
  const b = botonPagina(texto, { tipo: "primario", titulo: etiqueta });
  b.setAttribute("aria-label", etiqueta);
  return b;
};
