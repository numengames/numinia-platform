// Left-hand index for management pages. Keep the actual controls mounted: changing page must not
// discard an unsaved world card, a pending switch or a director's line.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { abrirEntrada, disponible, ENTRADAS } from "./indice-juego.ts";
import { marcoDeId, ponerAcceso } from "./marco-casa.ts";
import { el } from "./dom.ts";
import { cabeza, dosPaginas, fila, leer, nota, volverALista } from "./piezas.ts";
import { teclas } from "./teclas.ts";
import "./entorno-ventana.css";

type Nombre = () => string;
type Parte = { id: string; icono: string; nombre: Nombre; contenido: HTMLElement; visible?: () => boolean; portada?: Nombre };

// Only built-in scene ids have translations. Adventure names belong to their authors.
const entornos = new Map<string, Nombre>([
  ["día", () => tx("Day", "Día")], ["amanecer", () => tx("Dawn", "Amanecer")], // i18n-ok: built-in scene ids.
  ["atardecer", () => tx("Sunset", "Atardecer")], ["noche", () => tx("Night", "Noche")],
  ["niebla", () => tx("Fog", "Niebla")], ["tormenta", () => tx("Storm", "Tormenta")],
  ["nublado", () => tx("Overcast", "Nublado")], ["jardín", () => tx("Garden", "Jardín")], // i18n-ok: built-in scene ids.
]);
export const nombreEntorno = (id: string, original = id) => entornos.get(id)?.() ?? original;

/** A link opens the real door, never an imitation of the tool. The index checks permission again at click time. */
export function enlaceMundo(id: string, dialog: HTMLDialogElement): HTMLButtonElement {
  const entrada = ENTRADAS.find((x) => x.id === id)!;
  const nombre = entrada.nombre();
  const icono = id === "ir-entorno" ? "mountains" : id === "ir-director" ? "eye" : entrada.icono;
  const marca = entrada.tecla && teclas.etiqueta(entrada.tecla);
  const b = fila({ icono, nombre, marca, va: !marca, alPulsar: () => {
    if (!disponible(entrada)) { b.hidden = true; return; }
    dialog.querySelector<HTMLButtonElement>(".mc-cab .cerrar")?.click();
    abrirEntrada(entrada);
  } });
  b.dataset.puertaMundo = id;
  return b;
}

/** Live requests only exist while the real inbox offers its launcher. The other shortcuts
 * open a book door first, then select a page without issuing a command. */
export function atajoMundo(id: "directos" | "resultados" | "ficha", dialog: HTMLDialogElement) {
  const nombre = id === "directos" ? tx("Live requests", "Peticiones de directo") : id === "resultados" ? tx("Results", "Resultados") : tx("World settings", "Ajustes del mundo");
  const b = fila({ nombre, va: true, datos: { atajo: id }, alPulsar: () => {
    const abrir = puertaAtajo(id);
    if (!abrir) { b.hidden = true; return; }
    dialog.querySelector<HTMLButtonElement>(".mc-cab .cerrar")?.click();
    abrir.click();
    if (id === "resultados") document.querySelector<HTMLButtonElement>("#panel-director[open] #dj-clase")?.click();
    if (id === "ficha") document.querySelector<HTMLButtonElement>("#entorno-mundo[open] [data-vista=ficha]")?.click(); // i18n-ok: internal view selector.
  } });
  b.hidden = !puertaAtajo(id);
  return b;
}
function puertaAtajo(id: string) {
  if (id === "resultados" && !document.getElementById("dj-clase")) return null;
  if (id === "ficha" && !document.querySelector("#ficha-mundo:not([hidden])")) return null;
  const puerta = id === "directos" ? "abrir-directos" : id === "resultados" ? "dirigir" : "entorno-abrir";
  return document.querySelector<HTMLButtonElement>(`#${puerta}:not([hidden]):enabled`);
}

export function paginasMundo(panel: HTMLElement, nombre: Nombre, partes: Parte[]) {
  const { raiz, izq, pag } = dosPaginas(panel, "gestion");
  // Reserve space for feedback instead of covering the last visible controls with a sticky note.
  const estado = nota(""); estado.classList.add("estado"); estado.setAttribute("role", "status");
  raiz.append(el("div", { className: "lb-der" }, pag, estado));
  const dialog = panel.closest("dialog");
  const acceso = dialog && marcoDeId(dialog.id).acceso;
  const cab = dialog?.querySelector(".mc-cab h2");
  const vuelta = volverALista(raiz, nombre());
  pag.append(vuelta, ...partes.map((p) => p.contenido));
  let activa: Parte | undefined;
  const filas = new Map<Parte, HTMLButtonElement>();
  const elegir = (parte: Parte | undefined, pulsada = false) => {
    const distinta = parte !== activa;
    if (distinta) estado.textContent = "";
    activa = parte;
    for (const [p, b] of filas) {
      p.contenido.hidden = p !== activa;
      b.setAttribute("aria-current", String(p === activa));
      b.querySelector(".lb-va")!.textContent = p === activa ? "✓" : "›";
    }
    const titulo = activa?.portada?.() ?? nombre();
    if (cab) { cab.textContent = titulo; cab.setAttribute("title", titulo); }
    izq.querySelector(".lb-titulo")!.textContent = titulo;
    if (dialog && acceso) ponerAcceso(dialog, activa?.portada ? "" : acceso);
    if (pulsada) {
      leer(raiz);
      if (vuelta.getClientRects().length) vuelta.focus({ preventScroll: true });
    }
    if (distinta || pulsada) pag.scrollTop = 0;
  };
  const refrescar = () => {
    for (const [p, b] of filas) {
      const oculta = p.visible?.() === false;
      if (b.hidden !== oculta) b.hidden = oculta;
    }
    if (!activa || filas.get(activa)?.hidden) elegir(partes.find((p) => !filas.get(p)?.hidden));
    for (const b of raiz.querySelectorAll<HTMLButtonElement>("[data-puerta-mundo]")) {
      const x = ENTRADAS.find((e) => e.id === b.dataset.puertaMundo);
      const oculta = !x || !disponible(x);
      if (b.hidden !== oculta) b.hidden = oculta;
    }
    for (const b of raiz.querySelectorAll<HTMLButtonElement>("[data-atajo]")) {
      const oculta = !puertaAtajo(b.dataset.atajo!);
      if (b.hidden !== oculta) b.hidden = oculta;
    }
  };
  const actualizarTeclas = () => {
    if (!dialog) return;
    for (const b of izq.querySelectorAll<HTMLButtonElement>("[data-puerta-mundo]")) {
      const entrada = ENTRADAS.find((e) => e.id === b.dataset.puertaMundo);
      if (entrada?.tecla) b.replaceChildren(...enlaceMundo(entrada.id, dialog).childNodes);
    }
  };
  alCambiarIdioma(() => {
    izq.replaceChildren(...cabeza(tx("World editing", "Edición del mundo"), nombre()));
    vuelta.lastElementChild!.textContent = nombre();
    for (const p of partes) {
      const b = fila({ icono: p.icono, nombre: p.nombre(), va: true, datos: { vista: p.id }, alPulsar: () => elegir(p, true) });
      filas.set(p, b); izq.append(b);
    }
    if (dialog && acceso !== "ir-director") {
      const mover = (id: string) => {
        const parte = partes.find((p) => p.id === id);
        if (parte) izq.append(filas.get(parte)!);
      };
      izq.append(enlaceMundo("ir-construir", dialog));
      if (acceso === "ir-entorno") {
        mover("escena"); izq.append(enlaceMundo("ir-funciones", dialog)); mover("ficha");
      } else izq.append(enlaceMundo("ir-entorno", dialog), atajoMundo("ficha", dialog));
      izq.append(enlaceMundo("ir-director", dialog), enlaceMundo("ir-editar", dialog));
      for (const id of ["elementos", "cielo", "gestion", "funciones", "piezas"]) mover(id);
    }
    elegir(activa); refrescar();
  });
  teclas.alCambiar(actualizarTeclas);
  vuelta.addEventListener("click", () => { if (activa) filas.get(activa)?.focus(); });
  // The builder handles its own shortcut, including while its code is still loading.
  // Yield only once it has actually opened, just as when clicking the Build row.
  const construir = document.getElementById("construir");
  const alConstruir = new MutationObserver(() => {
    if (dialog?.open && construir?.getAttribute("aria-expanded") === "true") {
      dialog.querySelector<HTMLButtonElement>(".mc-cab .cerrar")?.click();
    }
  });
  dialog?.addEventListener("toggle", () => {
    alConstruir.disconnect();
    if (!dialog.open) return;
    izq.scrollTop = pag.scrollTop = 0;
    if (construir) alConstruir.observe(construir, { attributes: true, attributeFilter: ["aria-expanded"] });
  });
  dialog?.addEventListener("close", () => {
    if (dialog.open) return;
    raiz.classList.remove("lb-leyendo"); izq.scrollTop = pag.scrollTop = 0;
    estado.textContent = "";
    elegir(partes.find((p) => p.visible?.() !== false));
  });
  return { pag, izq, estado, refrescar };
}
