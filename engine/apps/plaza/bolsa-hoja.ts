// The two loose sheets have a return arrow and a short footer, but no book shortcuts.
import { anunciar, type Dialogo } from "./paneles.ts";
import { el } from "./dom.ts";
import { boton, dosPaginas, ic, nota } from "./piezas.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { teclas } from "./teclas.ts";

export function hoja(panel: Dialogo, clase: string, texto: () => string, atras = panel.cerrar) {
  const volver = el("button", { className: "mc-boton mc-volver", type: "button" }, ic("arrow-u-up-left", 16));
  volver.addEventListener("click", atras);
  panel.dialog.querySelector("header")?.prepend(volver);
  const pie = el("span"), salir = boton("", { alPulsar: atras });
  salir.className = "mc-esc";
  const rotular = () => {
    volver.title = tx("Back", "Volver"); volver.setAttribute("aria-label", volver.title);
    pie.textContent = texto(); salir.textContent = tx("Esc · Back", "Esc · Volver");
  };
  alCambiarIdioma(rotular); teclas.alCambiar(rotular);
  // The HUD's live notices sit behind the sheet, especially on a phone. Keep the reply in sight until the next action.
  const aviso = nota(""); aviso.classList.add("hoja-aviso"); aviso.hidden = true;
  aviso.setAttribute("aria-hidden", "true"); // anunciar already speaks the same message
  const limpiar = () => { aviso.hidden = true; };
  panel.dialog.addEventListener("click", limpiar, true);
  panel.dialog.addEventListener("keydown", limpiar, true);
  panel.dialog.addEventListener("close", limpiar);
  panel.dialog.append(aviso, el("footer", { className: "mc-pie hoja-pie" }, pie, salir));
  const informar = (mensaje: string) => {
    if (panel.abierto) { aviso.textContent = mensaje; aviso.hidden = false; }
    anunciar(mensaje);
  };
  return { ...dosPaginas(panel.cuerpo, clase), informar };
}
