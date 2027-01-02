// An undiscovered plate must not reveal the subject, even through its illustration.
import { ic, ilustracion } from "./piezas.ts";
import type { Lamina } from "./libro-codice-datos.ts";

export function dibujo(l: Lamina, icono: string): HTMLElement {
  return ilustracion(ic(!l.visto ? "lock-key" : l.rol === "persona" ? "user" : icono, 72));
}
