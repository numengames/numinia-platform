import { icono } from "./iconos.ts";
import { montarTip } from "./tip.ts";

montarTip(); // one set of listeners per page, whoever asks first

export function rotulo(b: HTMLButtonElement, nombre: string) {
  b.setAttribute("aria-label", nombre); b.dataset.tip = nombre; // the one tooltip (tip.ts), not the native title
}

/** Only catalogue icons enter the markup. World names are plain attributes. */
export function botonIcono(nombre: string, dibujo: string, accion: () => void) {
  const b = document.createElement("button"); b.type = "button"; b.onclick = accion;
  b.dataset.lmIcono = ""; b.innerHTML = icono(dibujo);
  rotulo(b, nombre); return b;
}
