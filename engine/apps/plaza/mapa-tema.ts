// A canvas cannot use var(). Resolve the house tokens on mount and on opening the spread, never per marker.
import { leerFondo, type Paleta, type RGB } from "../../packages/client/src/mapa-pintado.ts";

export let PAPEL: string, TINTA: string, LINEA: string, BORDE: string, ELEV: string, AVISO: string, HECHO: string;
export let BYN = false, escalaTexto = 1;
export function temaMapa(byn: boolean): void { BYN = byn; }

export function leerTema(oscuro: boolean, estilo: Pick<CSSStyleDeclaration, "getPropertyValue"> = getComputedStyle(document.documentElement)): Paleta {
  // A world's surface can be translucent. A painted map needs the same RGB, but opaque.
  const color = (nombre: string): string => estilo.getPropertyValue(`--n-${nombre}`).trim().replace(/^rgba\(([^,]+,[^,]+,[^,]+),[^)]+\)$/, "rgb($1)");
  const rgb = (css: string): RGB => leerFondo(css.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3"))!;
  escalaTexto = Math.max(1, Number(estilo.getPropertyValue("--escala-texto")) || 1);
  const invertir = oscuro && !BYN;
  PAPEL = color(invertir ? "texto" : "sup"); TINTA = color(invertir ? "sup" : "texto");
  LINEA = color(invertir ? "contorno" : "linea"); BORDE = color("borde"); ELEV = color(invertir ? "accion-h" : "elev");
  AVISO = color("grana"); HECHO = color("hecho");
  return { papel: rgb(PAPEL), tinta: rgb(TINTA), tintaA: 0.72, tonos: [rgb(ELEV), rgb(LINEA), rgb(BORDE)], agua: rgb(color("texto2")) };
}
