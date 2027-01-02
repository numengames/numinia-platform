// What the book's sections share: the two-column frame inside the `cuerpo` they are given (a list on the left, a paper page on the right),
// small DOM builders (text always goes in as text: names of things come from the world and are never trusted as HTML) and the icon helper.
import { dosPaginas } from "./piezas.ts";
import { ponerFuentesLibro } from "./fuentes.ts";
import "./libro-secciones.css";

export { etiqueta, fila, ic } from "./piezas.ts";

export type Id = "saber" | "mapa" | "codice";

/** The two pages of a section: classes `lb-<id>-cuerpo / -izq / -pag` (piezas.ts). */
export function armazon(cuerpo: HTMLElement, id: Id): { raiz: HTMLElement; izq: HTMLElement; pag: HTMLElement } {
  ponerFuentesLibro(cuerpo.ownerDocument);
  return dosPaginas(cuerpo, `lb-${id}`);
}
