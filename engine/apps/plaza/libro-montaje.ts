// The traveller's book, assembled: an area where the chosen section paints its two pages, and the strip of sections (ARIA tabs, arrow
// keys) that sits in the foot of the frame. Changing section changes only what is inside the area; the box never moves or resizes.
// A section is a `Seccion` (libro-seccion.ts) and sees only its own area. The frame (box, head, foot) is marco-casa.ts, the same for
// every big window of the page.
// On a computer the strip shows the three sections of the approved foot (Adventures, Index, Map) and the index leads to the rest; a phone
// shows all of them with their names.
import { icono } from "./iconos.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { indiceConTecla } from "./libro-logica.ts";
import { el } from "./dom.ts";
import { teclas } from "./teclas.ts";
import "./libro-dom.ts";
import type { Seccion } from "./libro-seccion.ts";

type Id = Seccion["id"];
/** A section may tell the header which of its sheets is on show («Find adventures»): an event on its own area. The name takes the place of
 * the section's; "" gives it back. The name of a thing (an adventure, a badge) is the title of its page, never the head's. */
export const EVENTO_MIGAS = "libro:migas";
/** The sections a computer keeps in the foot, in their order there. */
const EN_EL_PIE: readonly Id[] = ["aventuras", "indice", "mapa"];
const enMovil = (): boolean => document.documentElement?.dataset?.aparato?.startsWith("movil") === true;

export type Montaje = { ir(id: Id, foco?: boolean): void; actual(): Id; refrescar(): void; desmontar(): void };

/** `tira`: the foot's place for the strip of sections (without it the strip goes over the pages); `titulo`: the head's;
 * `alIr`: told at each change of section. */
export function montarSecciones(raiz: HTMLElement, secciones: readonly Seccion[], o: { titulo?: HTMLElement; tira?: HTMLElement; inicial?: Id; alIr?: (id: Id) => void } = {}): Montaje {
  const riel = el("div", { className: "lb-riel" }), area = el("div", { className: "lb-area" });
  riel.setAttribute("role", "tablist");
  riel.setAttribute("aria-orientation", "horizontal");
  area.setAttribute("role", "tabpanel");
  area.id = "libro-area";
  raiz.classList.add("lb-libro");
  if (o.tira) { raiz.replaceChildren(area); o.tira.replaceChildren(riel); } else raiz.replaceChildren(riel, area);
  let id: Id = secciones.some((s) => s.id === o.inicial) ? o.inicial! : secciones[0].id;
  let viva: ReturnType<Seccion["montar"]> | null = null;
  const botones = new Map<Id, HTMLButtonElement>();
  const aLaVista = (): Seccion[] => { const v = secciones.filter((s) => !botones.get(s.id)!.hidden); return v.length ? v : [...secciones]; };

  const rotular = (): void => {
    riel.setAttribute("aria-label", tx("Book sections", "Secciones del libro"));
    const movil = enMovil();
    for (const s of secciones) {
      const b = botones.get(s.id)!, t = s.id === "aventuras" ? teclas.etiqueta("misiones") : "";
      b.hidden = !movil && !EN_EL_PIE.includes(s.id);
      b.setAttribute("aria-label", t ? `${s.titulo()} (${t})` : s.titulo());
      b.title = t ? `${s.titulo()} · ${t}` : s.titulo();
      b.querySelector(".lb-nombre")!.textContent = s.titulo();
      b.setAttribute("aria-selected", String(s.id === id));
    }
    // one stop of the Tab key: the chosen section, or the first one on sight when the chosen one is not in the strip
    const parada = aLaVista().find((s) => s.id === id) ?? aLaVista()[0];
    for (const [k, b] of botones) b.tabIndex = k === parada.id ? 0 : -1;
    titular();
  };
  // The head has two levels at most, as it was drawn: «Book /» (the frame writes it) and the name of what is on show. A narrow head shortens the name, so it is its tooltip too.
  let hoja = "";
  const titular = (): void => { const t = hoja || secciones.find((s) => s.id === id)!.titulo(); if (o.titulo) { o.titulo.textContent = t; o.titulo.title = t; } };
  const orden = (x: Seccion): number => { const i = EN_EL_PIE.indexOf(x.id); return i < 0 ? EN_EL_PIE.length : i; };
  for (const s of enMovil() ? secciones : [...secciones].sort((a, b) => orden(a) - orden(b))) {
    const b = el("button", { className: "lb-sep" });
    b.type = "button";
    b.id = `libro-tab-${s.id}`;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", area.id);
    b.dataset.sec = s.id;
    const marca = el("span", { className: "lb-sep-ic" }); marca.setAttribute("aria-hidden", "true"); marca.innerHTML = icono(s.icono, 20);
    b.append(marca, el("span", { className: "lb-nombre" }));
    b.addEventListener("click", () => ir(s.id));
    botones.set(s.id, b);
    riel.append(b);
  }
  riel.addEventListener("keydown", (e) => {
    const fila = [...botones.keys()].map((k) => secciones.find((s) => s.id === k)!).filter((s) => !botones.get(s.id)!.hidden);
    const i = fila.findIndex((s) => botones.get(s.id) === document.activeElement);
    const j = indiceConTecla(fila.length, i, e.key);
    if (j < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    ir(fila[j].id, true);
  });
  const alMigas = (e: Event): void => { hoja = (e as CustomEvent<string>).detail || ""; titular(); };
  area.addEventListener(EVENTO_MIGAS, alMigas);

  function ir(nuevo: Id, foco = false): void {
    const s = secciones.find((x) => x.id === nuevo);
    if (!s) return;
    if (viva && nuevo === id) { viva.reabrir?.(); if (foco) botones.get(id)?.focus(); return; }
    viva?.desmontar?.();
    viva = null;
    id = nuevo;
    area.replaceChildren();
    area.className = `lb-area lb-seccion-${id}`;
    area.setAttribute("aria-labelledby", `libro-tab-${id}`);
    hoja = "";
    rotular(); o.alIr?.(id);
    viva = s.montar(area);
    if (foco) botones.get(id)?.focus();
  }
  ir(id);
  return {
    ir, actual: () => id,
    refrescar: () => { rotular(); viva?.refrescar?.(); },
    desmontar: () => { viva?.desmontar?.(); viva = null; area.removeEventListener(EVENTO_MIGAS, alMigas); },
  };
}
