// THE FRAME of every window of the page, as the approved wireframes draw it. One component, four sizes:
//
//   libro   the open book, 1040 × 665: the book itself (#libro) and every window that is one of its sections (People, Notices, Settings,
//           the big map, Keys, Environment…). Head: back to the index · «Book / section» · «To the bar» · close. Foot: the doors of the
//           book and «Esc · Back». One at a time (ventanas.ts, `familia`), so changing section never piles windows up.
//   hoja    a loose sheet beside the book, 760 × 650: the bag.
//   ficha   a card, 446 wide: you.
//   suelta  a window of its own, outside the book, 820 × 665: reading, a lock, an activity.
//   otro    keeps the size it had (phrases, small questions): only the head is dressed.
//
//   vestirMarco(panel, { marco, acceso? })   dresses ONE window. Idempotent. The content stays with the window's own file.
//   ponerPuertas(pagina)                     what the head and the foot open, given once (marco-puertas.ts): the frame knows no window.
//   ponerAcceso(panel, id)                   the access «To the bar» offers and the foot marks (the book says it at each section).
//   tiraDelPie(panel)                        the place of the foot where the book puts its strip of sections.
//
// Everything is HTML and CSS (marco-casa.css reads the same sizes: test/marco-casa.test.ts compares them); nothing runs per frame.
import { icono } from "./iconos.ts";
import { pintarCerrar } from "./cerrar.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";

void import("./marco-casa-estilo.ts").catch(() => null); // the look (marco-casa.css) is a side chunk; under node there is no CSS

export type Marco = "libro" | "hoja" | "ficha" | "suelta" | "otro";

/** The box of each frame, in px. «otro» keeps the size the window already had. */
export const MARCOS: Readonly<Record<Exclude<Marco, "otro">, { ancho: number; alto: number }>> = {
  libro: { ancho: 1040, alto: 665 }, hoja: { ancho: 760, alto: 650 }, ficha: { ancho: 446, alto: 665 },
  suelta: { ancho: 820, alto: 665 },
};

/** Which frame each window of the page wears, and the access of the index (indice-juego.ts) that opens it. Any other id is «otro». */
const VENTANAS: Readonly<Record<string, { marco: Marco; acceso?: string }>> = {
  libro: { marco: "libro" },
  "combate-panel": { marco: "suelta" },
  actividades: { marco: "suelta", acceso: "ir-actividades" },
  "construir-acceso": { marco: "libro" }, "cerradura-teclado": { marco: "suelta" }, lectura: { marco: "suelta" },
  "lista-biblioteca": { marco: "libro" }, "lista-colocados": { marco: "libro" }, "lista-cable": { marco: "libro" },
  ajustes: { marco: "libro", acceso: "ir-ajustes" }, gente: { marco: "libro", acceso: "ir-gente" }, "avisos-centro": { marco: "libro", acceso: "ir-avisos" },
  "mapa-grande": { marco: "libro", acceso: "ir-mapa-grande" }, teclas: { marco: "libro", acceso: "ir-teclas" }, "pantalla-panel": { marco: "libro", acceso: "ir-pantalla" },
  "camara-panel": { marco: "libro", acceso: "ir-camara" },
  "live-requests": { marco: "libro" },
  "panel-director": { marco: "libro", acceso: "ir-director" },
  "entorno-mundo": { marco: "libro", acceso: "ir-entorno" }, "funcionalidades-mundo": { marco: "libro", acceso: "ir-funciones" }, "menu-juego": { marco: "libro", acceso: "ir-menu-juego" },
  "editar-interfaz": { marco: "libro", acceso: "ir-editar" },
  inventario: { marco: "hoja" }, "bienes-recibos": { marco: "hoja" }, ficha: { marco: "ficha" }, "avatar-panel": { marco: "hoja" },
};
export const marcoDeId = (id: string): { marco: Marco; acceso?: string } => VENTANAS[id] ?? { marco: "otro" };

export type Puerta = { id: string; icono: string; nombre(): string; abrir(): void };
export type Pagina = {
  /** The doors of the foot, in their order. */
  puertas: readonly Puerta[];
  /** Back to the index of the book; from the index itself, back to the world. */
  indice(): void;
  /** Puts an access on the action bar, and whether the bar takes it. */
  fijar(acceso: string): void; puedeFijar(acceso: string): boolean;
};
let pagina: Pagina | null = null;
const marcos = new Map<HTMLElement, () => void>(); // each dressed book frame and how it is painted again
export function ponerPuertas(p: Pagina): void { pagina = p; for (const pintar of marcos.values()) pintar(); }

/** The doors the book already has as tabs of its own strip (libro-montaje.ts). */
const EN_LA_TIRA: ReadonlySet<string> = new Set(["ir-aventuras", "indice", "ir-indice", "ir-mapa"]);

// Keep native keyboard activation. Keyup must still reach the world to release held movement keys.
function teclaEnControl(e: KeyboardEvent): void {
  if (teclaDeBoton(e) || (e.code === "Space" && e.target instanceof HTMLElement && e.target.matches("input, select, summary"))) e.stopPropagation();
}

const hijos = (e: HTMLElement): HTMLElement[] => Array.from(e.children) as HTMLElement[];
const esCabecera = (e: HTMLElement): boolean => e.tagName === "HEADER" || e.classList.contains("cabeza") || e.classList.contains("cabecera");
const esCierre = (b: HTMLElement): boolean => b.tagName === "BUTTON" && (b.classList.contains("cerrar") || b.classList.contains("cierre") || /-cerrar$/.test(b.id));
const crear = (tag: string, clase: string): HTMLElement => { const e = document.createElement(tag); e.className = clase; if (tag === "button") (e as HTMLButtonElement).type = "button"; return e; };

/** Dresses `panel` with the house frame. Safe to call twice. The panel keeps its own id, content, listeners and key. */
export function vestirMarco(panel: HTMLElement, o: { marco: Marco; acceso?: string }): void {
  panel.addEventListener("keydown", teclaEnControl);
  panel.classList.add("marco-casa");
  panel.dataset.marco = o.marco;
  if (o.acceso) panel.dataset.acceso = o.acceso;
  const cab = hijos(panel).find(esCabecera);
  if (!cab) return; // a window without a head keeps just the box
  cab.classList.add("mc-cab");
  const nombre = hijos(cab).find((k) => k.tagName === "H2");
  if (nombre && panel.tagName === "DIALOG") { nombre.tabIndex = -1; nombre.setAttribute("autofocus", ""); } // opening says the window's name; otherwise the browser picks the first button and its tooltip pops up
  const cierre = hijos(cab).find(esCierre);
  if (cierre && !cierre.classList.contains("cierre")) {
    // the language system would rewrite the label from data-en/data-es and wipe the icon: the close control owns its words
    for (const a of ["data-en", "data-es", "data-en-aria-label", "data-es-aria-label", "data-en-title", "data-es-title"]) cierre.removeAttribute(a);
    cierre.classList.add("cerrar");
    pintarCerrar(cierre);
  }
  if (o.marco === "libro" && !marcos.has(panel)) vestirLibro(panel, cab, cierre);
}

/** The head and the foot of the book's frame. */
function vestirLibro(panel: HTMLElement, cab: HTMLElement, cierre: HTMLElement | undefined): void {
  const esElLibro = panel.id === "libro"; // its sections change inside it; any other window closes and the next one opens in its place
  const cerrar = (): void => cierre?.click();
  const volver = crear("button", "mc-boton mc-volver"), de = crear("span", "mc-de"), fijar = crear("button", "mc-boton mc-fijar");
  const pie = crear("footer", "mc-pie"), tira = crear("div", "mc-tira"), puertas = crear("nav", "mc-puertas"), esc = crear("button", "mc-esc");
  volver.innerHTML = icono("arrow-u-up-left", 20);
  de.setAttribute("aria-hidden", "true"); // the window's name is its own title
  cab.insertBefore(de, cab.firstChild); cab.insertBefore(volver, de);
  if (cierre) cab.insertBefore(fijar, cierre); else cab.append(fijar);
  pie.append(tira, puertas, esc); panel.append(pie);

  const pintar = (): void => {
    const acceso = panel.dataset.acceso ?? "", enIndice = esElLibro && (!acceso || acceso === "ir-indice");
    const atras = enIndice ? tx("Back to the world", "Volver al mundo") : tx("Back to the index", "Volver al índice");
    volver.setAttribute("aria-label", atras); volver.dataset.tip = atras; // the one tooltip (tip.ts), not the native title
    de.textContent = `${tx("Book", "Libro")} /`;
    fijar.hidden = !acceso || !pagina?.puedeFijar(acceso);
    fijar.innerHTML = icono("push-pin", 18); // Only the built-in icon is markup.
    const texto = crear("span", ""); texto.textContent = tx("To the bar", "A la barra"); fijar.append(texto);
    const fija = tx("Add this section to the bar", "Añadir la sección a la barra");
    fijar.dataset.tip = fija; fijar.setAttribute("aria-label", fija);
    esc.textContent = `Esc · ${tx("Back", "Volver")}`;
    puertas.setAttribute("aria-label", tx("Other sections", "Otras secciones"));
    puertas.replaceChildren(...(pagina?.puertas ?? []).filter((p) => !(esElLibro && EN_LA_TIRA.has(p.id))).map((p) => {
      const b = crear("button", "mc-puerta"), nombre = p.nombre();
      b.dataset.puerta = p.id; b.innerHTML = icono(p.icono, 20); b.dataset.tip = nombre; b.setAttribute("aria-label", nombre);
      if (p.id === acceso) b.setAttribute("aria-current", "page");
      b.addEventListener("click", () => { if (p.id === panel.dataset.acceso) return; if (!esElLibro) cerrar(); p.abrir(); });
      return b;
    }));
  };
  marcos.set(panel, pintar);
  alCambiarIdioma(pintar); // runs now too
  volver.addEventListener("click", () => { if (!esElLibro) cerrar(); pagina?.indice(); });
  fijar.addEventListener("click", () => { const a = panel.dataset.acceso; if (a) pagina?.fijar(a); });
  esc.addEventListener("click", cerrar);
}

/** The current access for the bar and the foot. Empty when a page has no shortcut. */
export function ponerAcceso(panel: HTMLElement, acceso: string): void { panel.dataset.acceso = acceso; marcos.get(panel)?.(); }

/** The place of the foot where the book puts its strip of sections (undefined on a window with no foot). */
export function tiraDelPie(panel: HTMLElement): HTMLElement | undefined {
  const pie = hijos(panel).find((k) => k.classList.contains("mc-pie"));
  return pie && hijos(pie).find((k) => k.classList.contains("mc-tira"));
}

/** The windows no crearDialogo builds: the book and Settings. Call once, after the page has mounted both. */
export function vestirPaneles(doc: Document = document): void {
  for (const id of ["libro", "ajustes"]) { const p = doc.getElementById(id); if (p) vestirMarco(p, marcoDeId(id)); }
}
