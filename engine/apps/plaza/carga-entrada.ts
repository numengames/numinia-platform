// A status sheet, not a blocking dialog: the existing progress, deadline and input handover stay authoritative.
import { el } from "./dom.ts";
import { cabeza, datos, dosPaginas, nota, parrafo, titulo } from "./piezas.ts";
import { vestirMarco } from "./marco-casa.ts";
import { esTactil } from "./perfil-aparato.ts";
import { teclas } from "./teclas.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import "./carga-entrada.css";

export function presentar(pantalla: HTMLElement, mundo: string, nombre: string, avatar: string | undefined, selector: boolean): void {
  const nombreEntrada = tx("Entry", "Entrada"), cuerpo = el("div", { className: "cuerpo" });
  const panel = el("section", { id: "entrada-acceso", className: "panel-j5" }, el("header", {}, titulo(nombreEntrada)), cuerpo);
  vestirMarco(panel, { marco: "suelta" });
  const { izq, pag } = dosPaginas(cuerpo, "entrada");
  izq.append(...cabeza(tx("World", "Mundo"), mundo));
  const identidad: [string, string][] = [[tx("Character", "Personaje"), nombre.trim() || tx("Guest", "Invitado")]];
  if (avatar) identidad.push([tx("Avatar", "Avatar"), avatar]);
  izq.append(datos(identidad));
  const mensaje = selector ? tx("If the avatar list opens, choose one and select Enter.", "Si aparece la lista de avatares, elige uno y pulsa Entrar.")
    : tx("You enter automatically when loading finishes.", "Entras automáticamente al terminar la carga.");
  const avanzar = teclas.etiqueta("adelante");
  const paso = esTactil() ? tx("Drag on the left to walk. Drag on the right to look around.", "Arrastra a la izquierda de la pantalla para andar y a la derecha para mirar.")
    : avanzar ? tx(`Hold ${avanzar} to walk. Drag to look around.`, `Mantén pulsada ${avanzar} para andar. Arrastra para mirar.`) : tx("Drag to look around.", "Arrastra para mirar.");
  pag.append(titulo(tx("Access", "Acceso")), parrafo(mensaje), nota(paso));
  const progreso = nota(tx("Loading…", "Cargando…")); progreso.setAttribute("role", "status");
  const pie = el("footer", { className: "mc-pie" }, progreso);
  panel.append(pie);
  // Keep the text opaque while the journey fades. It leaves with the original screen, without another timer.
  const capa = el("div", { id: "entrada-carga" }, panel);
  pantalla.after(capa);
  const actualizar = () => {
    if (pantalla.hidden) { observador.disconnect(); capa.remove(); return; }
    const piezas = pantalla.querySelector(".c-piezas")?.textContent;
    const aviso = pantalla.querySelector(".c-aviso:not([hidden])")?.textContent;
    const linea = [pantalla.dataset.p === "1" ? tx("Ready", "Todo listo") : tx("Loading…", "Cargando…"), piezas, aviso].filter(Boolean).join(" · ");
    if (progreso.textContent !== linea) progreso.textContent = linea;
  };
  const observador = new MutationObserver(actualizar);
  observador.observe(pantalla, { attributes: true, attributeFilter: ["hidden", "data-p"], subtree: true, childList: true }); actualizar();
}
