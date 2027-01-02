// Compatibility helpers for sections that assemble a page from arrays of pieces.
import { cabeza, grupo, leer, parrafo, volverALista } from "./piezas.ts";
export { volverALista };

// A narrow book hides the focused row when you choose it. Its back button is the
// first stop of the new page; on a wide book it is hidden and the row keeps focus.
export function leerDetalle(raiz: HTMLElement, pag: HTMLElement, fila: HTMLElement): void {
  leer(raiz);
  pag.scrollTop = 0;
  const atras = pag.querySelector<HTMLButtonElement>(".lb-volver");
  atras?.addEventListener("click", () => fila.focus({ preventScroll: true }), { once: true });
  atras?.focus({ preventScroll: true });
}

export const cabezaDetalle = (rotulo: string, titulo: string, entradilla: string): HTMLElement[] => [
  ...cabeza(rotulo, titulo), ...(entradilla ? [parrafo(entradilla)] : []),
];
export const inicioDeBloque = (texto: string): HTMLElement[] => [grupo(texto)];
