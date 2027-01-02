// The three build collections keep the list controller (search, voice, filters, keyboard, drag, pin and maximise).
// Move its live nodes, not copies: the left page chooses and the right page shows the results.
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { el } from "./dom.ts";
import { marcoDeId, vestirMarco } from "./marco-casa.ts";
import { cabeza, dosPaginas, fila, grupo, nota, titulo, vacio } from "./piezas.ts";
import { ventanas } from "./ventanas.ts";
import type { crearListaMundo } from "./lista-mundo.ts";

void import("./constructor-libro.css").catch(() => null); // no styles in node

export function libroConstructor(lista: ReturnType<typeof crearListaMundo>, tactil?: () => boolean) {
  const d = lista.ventana;
  const buscar = (s: string) => d.querySelector<HTMLElement>(s)!;
  const cab = buscar("header"), barra = buscar(".lm-barra"), cuenta = buscar(".lm-cuenta"), menu = buscar(".lm-menu"), resultados = buscar(".lm-cuerpo");
  const filas = buscar(".lm-filas"), columnas = buscar(".lm-columnas");
  cab.querySelector(".lm-asa")?.remove();
  cab.lastElementChild!.classList.add("cerrar");
  for (const b of cab.querySelectorAll("button:not(.cerrar)")) b.classList.add("mc-boton");
  const cuerpo = el("div", { className: "cuerpo" });
  const { izq, pag } = dosPaginas(cuerpo, "obra");
  const enlaces = el("nav"), encabezado = el("div"), que = titulo(""), ayuda = nota("");
  barra.querySelector(".lm-buscar")!.classList.add("lb-buscador");
  barra.querySelector(".lm-acciones")!.classList.add("lb-botonera");
  izq.append(encabezado, barra, cuenta, menu, enlaces);
  pag.append(que, ayuda, resultados);
  d.append(cuerpo);
  d.classList.replace("lista-mundo", "constructor-lista"); d.classList.add("panel-j5");
  vestirMarco(d, marcoDeId(d.id));
  // The list registered itself before it knew it belonged to the book. Keep its original close/focus listeners.
  const biblioteca = d.id === "lista-biblioteca", cable = d.id === "lista-cable";
  const instruccion = () => {
    if (biblioteca) return tactil?.()
      ? tx("Choose a model, aim and tap Place here.", "Elige un modelo, apunta y pulsa Colocar aquí.")
      : tx("Choose a model to place it or drag it into the world.", "Elige un modelo para colocarlo o arrástralo al mundo.");
    return cable ? tx("Choose a wire to edit it or create one with +.", "Elige un cable para editarlo o crea uno con +.") : tx("Choose an object to go to it and edit it.", "Elige un objeto para ir hasta él y editarlo.");
  };
  const abrir = lista.abrir;
  lista.abrir = () => {
    if (!d.open) {
      ayuda.textContent = instruccion();
      for (const id of ventanas.abiertas()) {
        const otra = ventanas.elemento(id);
        if (otra?.dataset.marco === "libro" && otra !== d) otra.querySelector<HTMLButtonElement>(".mc-cab .cierre")?.click();
      }
    }
    abrir();
  };
  alCambiarIdioma(() => {
    const construir = tx("Build", "Construir"), modelos = tx("Library", "Biblioteca"), objetos = tx("Placed", "Colocados"), cables = tx("Wiring", "Cable");
    encabezado.replaceChildren(...cabeza(construir, biblioteca ? modelos : cable ? cables : objetos));
    que.textContent = biblioteca ? tx("Models", "Modelos") : cable ? tx("Triggers", "Disparadores") : tx("World objects", "Objetos del mundo");
    ayuda.textContent = instruccion();
    enlaces.setAttribute("aria-label", construir);
    enlaces.replaceChildren(grupo(tx("Tools", "Herramientas")), fila({ icono: "crane-tower", nombre: construir, va: true, alPulsar: lista.cerrar }));
    for (const [id, nombre, icono, actual] of [["anadir", modelos, "plus", biblioteca], ["objetos", objetos, "list", !biblioteca && !cable], ["cable", cables, "lightning", cable], ["precision", tx("Precision", "Precisión"), "ruler", false], ["inspector", tx("Inspector", "Inspector"), "eye", false]] as const) {
      if (!actual) enlaces.append(fila({ nombre, icono, va: true, alPulsar: () => document.getElementById(`dock-${id}`)?.click() }));
    }
  });
  // Shared list controls are rebuilt on language, filter and view changes. Adapt only their new nodes, never watch the world.
  const controles = new MutationObserver(() => {
    for (const p of barra.querySelectorAll(".lm-par")) p.classList.add("lb-pestanas");
    for (const n of [barra, cuenta, menu, columnas]) for (const b of n.querySelectorAll("button:not(.lb-btn)")) b.classList.add("lb-btn");
  });
  for (const n of [barra, cuenta, menu, columnas]) controles.observe(n, { childList: true, subtree: true });
  new MutationObserver(() => {
    const hueco = filas.querySelector(".lm-vacio");
    if (!hueco) return;
    const accion = hueco.querySelector("button"); accion?.classList.add("lb-btn");
    const mensaje = hueco.querySelector("h3")?.textContent ?? "";
    hueco.replaceWith(vacio(cable ? "lightning" : "cube", mensaje, ...accion ? [accion] : []));
  }).observe(filas, { childList: true });
  return izq;
}
