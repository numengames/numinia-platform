// The PC design editor's catalogue: the page's real 2D components, each with a stable id and its live DOM node. It only reads: it mounts
// nothing, changes no attribute, adds no listener and gives no permission. Read on demand (the editor asks when it opens), never per frame.
// Names come from fixed tables, never from the DOM, where a label may carry a person's name. Contract: docs/extender/autor-catalogo.md.
import { MARCOS_PLAZA } from "../../packages/client/src/densidad.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import { EXCEPCIONES_BASE, PIEZAS_BASE } from "./autor-catalogo-datos.ts";
import { excepcionesDeclaradas, idValido, piezasDeclaradas } from "./autor-catalogo-registro.ts";
import type { Declaracion, Excepcion } from "./autor-catalogo-registro.ts";

export { declararPiezas, exceptuarPieza } from "./autor-catalogo-registro.ts";
export type { Declaracion, Excepcion } from "./autor-catalogo-registro.ts";

export type Pieza = { id: string; nombre: string; grupo: string; nodo: HTMLElement; funcion?: boolean; descripcion?: string; disponible?: boolean };

/** Frames that are themselves a button which does the same anywhere. `hud.accion` is not: what it does depends on what is in front. */
const MARCOS_FUNCION = new Set(["hud.misiones", "hud.chat.pastilla"]);
/** Where a `hidden` button means «not for you or not here» (role, device, world) and not «folded for now». */
const BOTONERAS = "#barra-arriba, #camara-menu, #menu-lista";
const EDITORES = "#autor-pc, #editar-interfaz, #editar-ui, #editar-barra, #editar-etiquetas, #editar-silueta";

function buscar(selector: string): HTMLElement | null {
  try { const n = document.querySelector(selector); return n instanceof HTMLElement ? n : null; } catch { return null; } // a bad selector of an addon: that piece is simply not there
}
const todas = (): readonly Declaracion[] => {
  const base = new Set(PIEZAS_BASE.map((d) => d.id)); // the table wins over a later declaration with the same id
  return [...PIEZAS_BASE, ...piezasDeclaradas().filter((d) => !base.has(d.id))];
};
export const excepciones = (): readonly Excepcion[] => [...EXCEPCIONES_BASE, ...excepcionesDeclaradas()];
// Persist optional components without instantiating them or granting capabilities.
export const referencias = () => ({
  ids: [...MARCOS_PLAZA.map(m=>m.id),...todas().map(d=>d.id)],
  funciones: [...MARCOS_FUNCION,...todas().filter(d=>d.funcion).map(d=>d.id)],
});

/** A real button can be used now? Looks at the button itself, not at the menu that holds it (a closed menu hides usable buttons). */
export function sePuede(b: HTMLButtonElement): boolean {
  return !b.disabled && b.getAttribute("aria-disabled") !== "true" && !(b.hidden && b.closest(BOTONERAS));
}

/** Roots of the page and buttons of the bars that nobody declared or left out. */
function sinDeclarar(vistos: ReadonlySet<Element>): HTMLElement[] {
  const fuera = new Set(excepciones().map((x) => x.id)), selectores = todas().map((d) => d.selector).filter((s): s is string => !!s);
  // a root whose inner box is declared (a veil around its window) is covered by that box
  const cubierta = (n: Element): boolean => selectores.some((s) => { try { const d = document.querySelector(s); return !!d && n.contains(d); } catch { return false; } });
  return [...document.querySelectorAll<HTMLElement>("body > *, :is(#barra-arriba, #camara-menu, #menu-lista) button")].filter((n) =>
    n instanceof HTMLElement && !vistos.has(n) && !fuera.has(n.id) && !n.matches("script, style, link, template, noscript, canvas") && !n.closest(EDITORES) && !cubierta(n));
}

export function catalogo(): Pieza[] {
  const piezas: Pieza[] = [], nodos = new Set<Element>(), ids = new Set<string>();
  const poner = (p: Pieza): void => {
    if (nodos.has(p.nodo) || ids.has(p.id) || p.nodo.closest(EDITORES)) return;
    nodos.add(p.nodo); ids.add(p.id);
    if (p.nodo instanceof HTMLButtonElement) p.disponible = sePuede(p.nodo); else delete p.funcion; // a function is always a real <button>
    piezas.push(p);
  };
  for (const m of MARCOS_PLAZA) {
    const nodo = buscar(m.selector);
    if (nodo) poner({ id: m.id, nombre: m.nombre, grupo: tx("Frames", "Marcos"), nodo, ...(MARCOS_FUNCION.has(m.id) ? { funcion: true } : {}) });
  }
  for (const d of todas()) {
    const nodo = buscar(d.selector ?? `#${CSS.escape(d.id)}`);
    if (nodo) poner({ id: d.id, nombre: tx(d.en, d.es), grupo: tx(d.grupo[0], d.grupo[1]), nodo, ...(d.funcion ? { funcion: true } : {}), ...(d.descripcion ? { descripcion: tx(d.descripcion[0], d.descripcion[1]) } : {}) });
  }
  // the slots of the action bar: places, not functions (what each one holds is the player's own choice, so it is not read)
  for (const b of document.querySelectorAll<HTMLElement>("#barra-huecos .bh[data-fila][data-hueco]")) {
    const f = Number(b.dataset.fila), h = Number(b.dataset.hueco);
    if (Number.isInteger(f) && Number.isInteger(h)) poner({ id: `barra-huecos.${f}.${h}`, nombre: tx(`Slot ${h + 1}, row ${f + 1}`, `Hueco ${h + 1}, fila ${f + 1}`), grupo: tx("Action bar slots", "Huecos de la barra de acciones"), nodo: b });
  }
  // nothing is left out in silence: what nobody declared shows under its own id, without function
  for (const n of sinDeclarar(nodos)) if (idValido(n.id)) poner({ id: n.id, nombre: `#${n.id}`, grupo: tx("Not declared", "Sin declarar"), nodo: n, descripcion: tx("Declare it: docs/extender/autor-catalogo.md", "Hay que declararla: docs/extender/autor-catalogo.md") });
  return piezas;
}

/** For whoever adds a component: what is declared but not in the page yet (a mechanic not loaded), and what is in the page undeclared. */
export function auditarCatalogo(): { sinMontar: string[]; sinDeclarar: string[] } {
  const piezas = catalogo(), ids = new Set(piezas.map((p) => p.id));
  const sinMontar = [...MARCOS_PLAZA.map((m) => m.id), ...todas().map((d) => d.id)].filter((id) => !ids.has(id));
  const declaradas = new Set([...todas().map((d) => d.id), ...MARCOS_PLAZA.map((m) => m.id)]);
  const vistos = new Set<Element>(piezas.filter((p) => declaradas.has(p.id)).map((p) => p.nodo));
  return { sinMontar, sinDeclarar: sinDeclarar(vistos).map((n) => (n.id ? `#${n.id}` : n.tagName.toLowerCase() + [...n.classList].map((c) => `.${c}`).join(""))) };
}
