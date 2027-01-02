// What the frame of the windows opens (marco-casa.ts): the six doors of its foot, the way back to the index and «To the bar». Each door is
// an entry of the index (indice-juego.ts), so the foot, the index and the bar always open the same thing. Called once by main.ts.
import { tx } from "../../packages/feature/src/idioma.ts";
import { ENTRADAS, abrirEntrada, vaEnLaBarra } from "./indice-juego.ts";
import { ATR_FILA, ATR_HUECO, ponerEnLaBarra } from "./libro-acciones-barra.ts";
import { abrirLibroEn, cerrarLibro, libroEnSeccion } from "./libro-contexto.ts";
import { ponerPuertas } from "./marco-casa.ts";
import type { Puerta } from "./marco-casa.ts";
import { anunciar, flotante } from "./paneles.ts";
import { alMontarSuelta, RANGO } from "./capas.ts";
import { registrarEnPagina, ventanas } from "./ventanas.ts";
import { teclado } from "./teclado.ts";

const puerta = (id: string): Puerta => {
  const x = ENTRADAS.find((e) => e.id === id)!;
  return { id, icono: x.icono, nombre: x.nombre, abrir: () => { abrirEntrada(x); } };
};

/** Puts the access on the first empty slot of the bar on screen, and says which one (or that there is none). */
async function fijar(id: string): Promise<void> {
  const x = ENTRADAS.find((e) => e.id === id), libre = document.querySelector<HTMLElement>(`#acciones [${ATR_HUECO}].vacio:not([hidden])`);
  if (!x) return;
  // The notice stack is behind the veil. Keep feedback in the frame that made the request.
  const marco = document.querySelector<HTMLDialogElement>(`dialog.marco-casa[open][data-acceso="${CSS.escape(id)}"]`);
  const texto = libre ? (await ponerEnLaBarra(x.nombre(), Number(libre.getAttribute(ATR_FILA) ?? 0), Number(libre.getAttribute(ATR_HUECO)), id)).texto
    : tx("The bar is full: take something off it first, or drag this onto a slot.", "La barra está llena: quita algo antes, o arrastra esto a un hueco.");
  anunciar(texto);
  if (!marco?.open || marco.dataset.acceso !== id) return;
  marco.querySelector(".mc-respuesta")?.remove();
  const estado = document.createElement("div");
  estado.className = "mc-respuesta";
  estado.setAttribute("role", "status");
  marco.querySelector(".mc-cab")?.after(estado);
  estado.textContent = texto;
  const quitar = (): void => { estado.remove(); marco.removeEventListener("close", quitar); };
  marco.addEventListener("close", quitar);
  setTimeout(quitar, 6000);
}

/** Extend the window's Tab order to the live controls below it. Keep native navigation within the window. */
function tabAlPie(e: KeyboardEvent): boolean | void {
  if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented) return;
  const marco = ventanas.elemento(ventanas.frente() ?? "") ?? document.querySelector<HTMLElement>("body.modo-foto > #foto:not([hidden])");
  if (!marco || marco.inert || document.querySelector("dialog:modal")) return;
  const actual = document.activeElement as HTMLElement | null;
  const pie = "#chat, #microfono, #acciones, #habilidades, #voz-qa, #inventario-abrir, #misiones";
  if (!actual || (!marco.contains(actual) && !actual.closest(pie))) return;
  const controles = (raiz: HTMLElement) => [raiz, ...raiz.querySelectorAll<HTMLElement>("button,input,textarea,select,a[href],[tabindex]")]
    .filter(x => x.tabIndex >= 0 && !x.matches(":disabled") && !x.closest("[inert]") && x.getClientRects().length && getComputedStyle(x).visibility === "visible");
  const dentro = controles(marco);
  if (marco.contains(actual)) {
    const i = dentro.indexOf(actual);
    // Photo mode has no dialog to keep Tab from also opening People. Let the browser move focus inside it.
    if (e.shiftKey ? i > 0 : i !== dentro.length - 1) return marco.id === "foto";
  }
  const abajo = pie.split(", ").flatMap(s => { const el = document.querySelector<HTMLElement>(s); return el ? controles(el) : []; });
  if (!abajo.length) return;
  const i = abajo.indexOf(actual), salto = e.shiftKey ? -1 : 1;
  const siguiente = i < 0 ? abajo.at(e.shiftKey ? -1 : 0) : abajo[i + salto] ?? dentro.at(e.shiftKey ? -1 : 0);
  if (!siguiente) return;
  e.preventDefault(); siguiente.focus(); return true;
}

export function montarPuertas(): void {
  if (flotante()) teclado.escuchar({ id: "marco:pie", capa: RANGO.panel, captura: true, enCampo: true, pulsar: tabAlPie });
  if (flotante()) alMontarSuelta((c, el) => {
    // ventana-base.ts toggles hidden for both the reader and the keypad, including server-driven closes.
    const id = el.id;
    el.setAttribute("aria-modal", "false");
    registrarEnPagina({ id, idCapa: c.id, el, abierta: c.abierta, cerrar: c.cerrar, titulo: () => el.getAttribute("aria-label") ?? "" });
    new MutationObserver(() => {
      if (el.hidden) ventanas.cerro(id); else ventanas.abrio(id);
    }).observe(el, { attributeFilter: ["hidden"] });
  });
  ponerPuertas({
    puertas: [
      puerta("ir-aventuras"),
      { id: "indice", icono: "book-open", nombre: () => tx("Index of the book", "Índice del libro"), abrir: () => { abrirLibroEn("indice"); } },
      puerta("ir-mapa"), puerta("ir-gente"), puerta("ir-ajustes"), puerta("ir-editar"),
    ],
    indice: () => { if (libroEnSeccion("indice")) cerrarLibro(); else abrirLibroEn("indice"); },
    puedeFijar: vaEnLaBarra,
    fijar: (id) => { void fijar(id); },
  });
}
