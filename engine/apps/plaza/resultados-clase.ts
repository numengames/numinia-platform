// H2: the page piece of «Resultados de la clase»: per question of the quests, how many times the class answered right, how many at the first try and how
// many wrong, with NO names (the server keeps and sends only counts; features/misiones/clase.ts). Only whoever may direct the world sees the button that opens
// it (director.ts) and only they are answered (the server decides). A question with too little data says «pocos datos» and no number. It is fetched the first
// time the button is used (a lazy chunk with its own look), so a world nobody directs never downloads it.
// Accessible: a labelled region, a real <table> (caption, column headers, one row header per question), a live line that says what happened, Escape or «Cerrar»
// closes it and the focus goes back to where it came from, every action is a plain button, and «empezar de cero» asks twice (a misclick would lose a class).
import { RANGO, capa } from "./capas.ts";
import { alCambiarIdioma, tx, ligar } from "../../packages/feature/src/idioma.ts";
import { pintarCerrar } from "./cerrar.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { boton, botonera, nota, vacio } from "./piezas.ts";
import { el } from "./dom.ts";
await import("./resultados-clase-estilo.ts").catch(() => null); // the look (CSS) is in before this module is; where there is no CSS (the tests under node) it does not matter

type Fila = { mision: string; titulo: string; paso: string; tema: string; pocos: boolean; respondidas: number; primera: number; fallos: number };
export type ControlClase = {
  estado: { filas: Fila[]; minimo: number; listo: boolean };
  pedir(): { ok: boolean; why?: string };
  reiniciar(): { ok: boolean; why?: string };
  alCambiar(f: () => void): () => void;
};

/** A question has lost its class when at least half of the answers to it were wrong at the first try or more were wrong than right: shown in the warm colour (and said in words for a screen reader too). */
export const fallaMucho = (f: Pick<Fila, "pocos" | "respondidas" | "primera" | "fallos">): boolean => !f.pocos && f.respondidas > 0 && f.primera * 2 < f.respondidas;
/** «7 de 10 a la primera»: the share of right answers that came at the first try, in words (the table has the numbers too). Empty when there is nothing to say. */
export const porcentaje = (f: Pick<Fila, "respondidas" | "primera">): number => (f.respondidas > 0 ? Math.round((f.primera * 100) / f.respondidas) : 0);

/** The panel in its box (`caja`, a hidden section of the page). All text goes in through textContent (a world's words are never HTML). */
export function crearResultadosClase(caja: HTMLElement, o: { clase: ControlClase; escribiendo(e: KeyboardEvent): boolean; anunciar(t: string): void }) {
  const { clase } = o;
  const titulo = ligar(el("h2"), "textContent", "Class results", "Resultados de la clase"), cerrarB = pintarCerrar(el("button", { className: "cerrar" }));
  const aviso = nota(""), estadoP = nota(""), cuerpo = el("div", { className: "cuerpo" });
  const actualizarB = ligar(boton("", { tipo: "primario" }), "textContent", "Refresh", "Actualizar"), cerosB = boton("", { tipo: "destructivo" });
  const botones = botonera(actualizarB, cerosB);
  estadoP.setAttribute("role", "status"); estadoP.setAttribute("aria-live", "polite");
  let volver: Element | null = null, seguro = false, esperando = false;
  const decir = (t: string) => { estadoP.textContent = t; };
  const pintar = () => {
    aviso.textContent = tx(
      `No names are shown. You can see the totals for each question once it has ${clase.estado.minimo} correct answers.`,
      `No se muestran nombres. Verás los totales de cada pregunta cuando alcance ${clase.estado.minimo} aciertos.`);
    if (!clase.estado.listo) { cuerpo.replaceChildren(nota(esperando ? tx("Loading results…", "Cargando resultados…") : "")); return; }
    const fs = clase.estado.filas.filter(Boolean);
    if (!fs.length) { cuerpo.replaceChildren(vacio("scroll", tx("No answers yet.", "Aún no hay respuestas."))); return; }
    const tabla = el("table"), cap = el("caption", { textContent: tx("Questions, from the most missed to the least in each adventure.", "Preguntas, de la más fallada a la menos dentro de cada aventura.") });
    const cab = el("tr");
    for (const t of [tx("Question", "Pregunta"), tx("Right", "Aciertos"), tx("At the first try", "A la primera"), tx("Wrong answers", "Fallos")]) { const th = el("th", { textContent: t }); th.scope = "col"; cab.append(th); }
    const thead = el("thead"); thead.append(cab);
    const tbody = el("tbody");
    for (const f of fs) {
      const tr = el("tr", { className: f.pocos ? "pocos" : undefined }), th = el("th", { textContent: f.tema }); th.scope = "row";
      th.append(el("span", { textContent: f.titulo, className: "mision" }));
      tr.append(th);
      if (f.pocos) {
        const td = el("td", { textContent: tx("Not enough data", "Pocos datos"), className: "pocos" }); td.colSpan = 3; tr.append(td);
      } else {
        const falla = el("td", { textContent: String(f.fallos) });
        if (fallaMucho(f)) { falla.className = "fallos-altos"; falla.append(el("span", { textContent: tx(" (many missed)", " (muy fallada)"), className: "solo-lector" })); }
        tr.append(el("td", { textContent: String(f.respondidas) }), el("td", { textContent: `${f.primera} (${porcentaje(f)} %)` }), falla);
      }
      tbody.append(tr);
    }
    tabla.append(cap, thead, tbody);
    cuerpo.replaceChildren(tabla);
  };
  const pedir = () => {
    esperando = true;
    const r = clase.pedir();
    if (!r.ok) {
      esperando = false; cuerpo.replaceChildren(); aviso.textContent = "";
      decir(r.why || tx("Could not load results. Try again.", "No se pudieron cargar los resultados. Inténtalo otra vez."));
      return;
    }
    pintar();
  };
  const normalCeros = () => { seguro = false; cerosB.textContent = tx("Start from zero", "Empezar de cero"); };
  const abrir = () => {
    if (!caja.hidden) return;
    volver = document.activeElement; caja.hidden = false; titulo.focus({ preventScroll: true }); normalCeros(); decir(""); pedir();
  };
  const cerrar = () => {
    if (caja.hidden) return;
    caja.hidden = true; normalCeros();
    if (volver instanceof HTMLElement && volver.isConnected) volver.focus({ preventScroll: true }); volver = null;
  };
  ligar(caja, "aria-label", "Class results", "Resultados de la clase"); caja.setAttribute("role", "region");
  titulo.tabIndex = -1; caja.tabIndex = 0; cerrarB.type = "button"; cerrarB.setAttribute("aria-keyshortcuts", "Escape"); actualizarB.type = "button"; cerosB.type = "button";
  const cab = el("header", { className: "cabeza" }); cab.append(titulo, cerrarB);
  caja.replaceChildren(cab, aviso, botones, estadoP, cuerpo);
  cerrarB.addEventListener("click", cerrar);
  actualizarB.addEventListener("click", () => { normalCeros(); decir(tx("Updating…", "Actualizando…")); pedir(); });
  cerosB.addEventListener("click", () => {
    if (!seguro) { seguro = true; cerosB.textContent = tx("Sure? Press again to erase the class totals", "¿Seguro? Pulsa otra vez para borrar los totales de la clase"); decir(tx("This erases the totals of every question for a new class. Students' own progress is not touched.", "Esto borra los totales de todas las preguntas para empezar una clase nueva. El progreso de cada alumno no se toca.")); return; }
    normalCeros(); const r = clase.reiniciar(); decir(r.ok ? tx("Totals erased: a new class begins.", "Totales borrados: empieza una clase nueva.") : (r.why ?? tx("Could not.", "No se pudo.")));
  });
  caja.addEventListener("pointerdown", (ev) => ev.stopPropagation()); // not a joystick touch
  caja.addEventListener("keydown", ev => { if (teclaDeBoton(ev)) ev.stopPropagation(); });
  caja.addEventListener("wheel", (ev) => ev.stopPropagation());
  capa({ id: "resultados-clase", rango: RANGO.panel, abierta: () => !caja.hidden, cerrar, el: () => caja });
  clase.alCambiar(() => {
    esperando = false;
    if (caja.hidden) return;
    pintar();
    if (clase.estado.listo) {
      const n = clase.estado.filas.filter(Boolean).length;
      decir(n ? tx(`${n} questions.`, `${n} preguntas.`) : "");
      o.anunciar(estadoP.textContent || tx("No answers yet.", "Aún no hay respuestas."));
    }
  });
  alCambiarIdioma(() => { normalCeros(); if (!caja.hidden) { decir(""); pedir(); } }); // ask again for the translated questions
  return { abrir, cerrar };
}
