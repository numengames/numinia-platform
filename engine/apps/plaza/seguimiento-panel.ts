// The tracker under the map: «Adventures · N», folding, one row per tracked adventure of your book with what to do now.
// A row opens the book on that adventure. A lazy chunk (misiones.ts loads it with the first active adventure), repainted only
// when what it says changes. Not a live region: the book and the announcements already carry the progress.
import { estadoPaso, segundosDe } from "./misiones.ts";
import type { Mision } from "./misiones.ts";
import { plegado, plegar, seguidas } from "./seguimiento-datos.ts";
import { el } from "./dom.ts";
import { fila, ic } from "./piezas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import "./seguimiento.css";

/** What to do now in that adventure: the first step to do (and how many more at once), or the one still waiting. */
function ahora(m: Mision, ahoras: ReadonlySet<string>): string {
  const ya = m.lista.filter((s) => estadoPaso(m, s, ahoras) === "ahora");
  if (ya.length) return ya.length > 1 ? `${ya[0].texto} (+${ya.length - 1})` : ya[0].texto;
  const s = m.lista.find((x) => x.n === m.paso), falta = s ? segundosDe(s) : 0;
  return s ? `${s.texto}${falta ? tx(` · in ${falta} s`, ` · en ${falta} s`) : ""}` : "";
}

export function crearSeguimiento(o: { libro(): readonly Mision[]; ahoras(): ReadonlySet<string>; abrir(id: string): void; ver(): void }): { pintar(): void } {
  const caja = el("section"), cabeza = el("button", { type: "button" }), lista = el("ul");
  caja.id = "seguimiento"; caja.hidden = true;
  lista.id = "seguimiento-lista";
  cabeza.className = "seg-cabeza";
  cabeza.setAttribute("aria-controls", lista.id);
  caja.append(cabeza, lista);
  document.body.append(caja);
  caja.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick or camera touch
  caja.addEventListener("keydown", (e) => { if (teclaDeBoton(e)) e.stopPropagation(); });
  // a mouse-clicked button keeps no focus (Space jumps)
  const suelta = (e: MouseEvent): void => { if (e.detail) (e.currentTarget as HTMLElement).blur(); };
  let firma = "";
  // under the compass and, when it shows, the microphone warning below it: measured, so neither needs to know this panel
  const encima = ["minimapa", "microfono-aviso"].map((id) => document.getElementById(id)).filter((e) => e !== null);
  const colocar = (): void => {
    const pie = Math.max(0, ...encima.map((e) => (e.offsetParent || e.getClientRects().length ? e.getBoundingClientRect().bottom : 0)));
    if (pie) caja.style.setProperty("--seg-top", `${Math.ceil(pie) + 6}px`); else caja.style.removeProperty("--seg-top");
  };
  const mirar = new ResizeObserver(colocar);
  for (const e of encima) mirar.observe(e);
  const pintar = (): void => {
    const activas = seguidas(o.libro());
    if (!activas.length) { if (!caja.hidden) caja.hidden = true; return; }
    if (caja.hidden) { colocar(); caja.hidden = false; }
    const ahoras = o.ahoras(), filas = activas.map((m) => [m.id, m.titulo, ahora(m, ahoras), m.seguida] as const);
    const f = JSON.stringify([idiomaActivo(), plegado(), filas]);
    if (f === firma) return;
    firma = f;
    const foco = caja.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined;
    caja.setAttribute("aria-label", tx("Adventure tracking", "Seguimiento de aventuras"));
    cabeza.replaceChildren(el("span", { textContent: tx(`Adventures · ${filas.length}`, `Aventuras · ${filas.length}`) }), ic("caret-down", 14, "seg-flecha"));
    cabeza.setAttribute("aria-expanded", String(!plegado()));
    lista.hidden = plegado();
    lista.replaceChildren(...filas.map(([id, nombre, sub, guiada]) => {
      const b = fila({ nombre, sub, va: true, datos: { id }, alPulsar: (e) => { suelta(e); o.abrir(id); } });
      b.classList.add("seg-fila");
      if (guiada) { b.dataset.guiada = ""; b.prepend(el("span", { textContent: tx("Followed: ", "La sigues: "), className: "solo-lector" })); }
      return el("li", {}, b);
    }));
    if (foco !== undefined) [...lista.querySelectorAll<HTMLElement>("button")].find((b) => b.dataset.id === foco)?.focus({ preventScroll: true });
  };
  cabeza.addEventListener("click", (e) => { suelta(e); plegar(!plegado()); pintar(); });
  return { pintar };
}
