// Top bar: a camera drop-down or a menu in the book frame. O goes straight to Settings. The entries are the real
// buttons each module already builds and keeps (foto.ts, graboso.ts, pantalla.ts, menu-ajustes…): this file only moves
// them into one list, so their ids, their own click handlers and their `hidden` rules stay where they were.
// WAI-ARIA menu button: aria-haspopup/expanded on the button, role=menu + menuitem, ↑ ↓ Home End move, Escape closes and
// gives focus back, Tab or a press outside closes. One menu open at a time. A menu with every entry hidden hides its
// button (the `hidden` attribute, never a CSS display), so the bar never shows a dead button.
import { RANGO, capa } from "./capas.ts";
import { flotante } from "./paneles.ts";
import { registrarEnPagina, ventanas } from "./ventanas.ts";
import { escribiendo } from "./escribiendo.ts";
import { teclas } from "./teclas.ts";
import { teclaDeBoton } from "./interruptor-ui.ts";
import { MUNDO, teclado } from "./teclado.ts";
import { el } from "./dom.ts";
import { ponerAcceso, vestirMarco } from "./marco-casa.ts";
import { cabeza, dosPaginas, fila, nota, tecla } from "./piezas.ts";
import { alCambiarIdioma, tx } from "../../packages/feature/src/idioma.ts";
import { botonVisible, cabeEnPantalla, derechaDelMenu, entradasVisibles, siguienteEntrada } from "./menu-logica.ts";
import { cadaVisible } from "../../packages/client/src/cada-visible.ts"; // principle 2: no repaint wake-ups while the page is hidden
void import("./menu-barra.css").catch(() => null); // no styles under node
/** P8: the least space (CSS px) a drop-down leaves between itself and the screen's edge. */
const MARGEN_PANTALLA = 8;

export type MenuBarra = {
  boton: HTMLButtonElement; menu: HTMLElement;
  abrir(porTeclado?: boolean): boolean; cerrar(foco?: boolean): void; alternar(porTeclado?: boolean): void;
  sincronizar(): void; readonly abierto: boolean;
};
const todos: MenuBarra[] = [];

export function montarMenuBarra(o: {
  id: string; barra: HTMLElement; boton: HTMLButtonElement; etiqueta: string; entradas: HTMLButtonElement[];
  tecla?: string;                          // e.g. "KeyP": opens and closes it (not while typing)
  accion?: string;                         // keymap v1: the action of teclas.ts; the key in effect wins over `tecla`
  puedeTecla?: (e: KeyboardEvent) => boolean; // the key waits when something else owns it (building, a dialog, a dartboard)
  hoja?: () => string;                     // wireframe «options»: not a drop-down but a page of the book, with this title
}): MenuBarra {
  const { boton, barra, entradas } = o;
  const flota = !!o.hoja && flotante();
  let volver: Element | null = null;
  const esTecla = (e: KeyboardEvent): boolean => (o.accion ? teclas.es(e, o.accion) : !!o.tecla && e.code === o.tecla);
  const menu: HTMLElement = document.createElement(o.hoja ? "dialog" : "div");
  menu.id = o.id; menu.className = o.hoja ? "menu-hoja panel-j5" : "menu-barra"; menu.hidden = true;
  const lista = o.hoja ? el("div", { className: "menu-hoja-lista" }) : menu; // what holds the entries
  lista.setAttribute("role", "menu"); lista.setAttribute("aria-label", o.etiqueta);
  boton.setAttribute("aria-haspopup", o.hoja ? "dialog" : "menu"); boton.setAttribute("aria-controls", o.id); boton.setAttribute("aria-expanded", "false");
  for (const b of entradas) {
    b.setAttribute("role", "menuitem"); b.tabIndex = o.hoja ? 0 : -1; b.classList.add(o.hoja ? "lb-fila" : "entrada-menu"); b.classList.remove("solo-icono");
    lista.appendChild(b);
  }
  if (o.hoja) pintarHoja(menu as HTMLDialogElement, lista, o.hoja, () => m.cerrar(true));
  else barra.appendChild(menu);
  let porTecladoAbierto = false;
  const ocultas = () => entradas.map((b) => !!b.hidden); // `hidden` may also be "until-found"
  const visibles = () => entradasVisibles(ocultas());
  const colocar = (): void => {
    menu.style.removeProperty("right");
    const rb = barra.getBoundingClientRect(), k = barra.offsetWidth > 0 && rb.width > 0 ? rb.width / barra.offsetWidth : 1;
    const pantalla = document.documentElement.clientWidth || innerWidth;
    menu.style.maxWidth = `${Math.max(0, (pantalla - 2 * MARGEN_PANTALLA) / k)}px`; // a menu wider than a tiny screen shrinks (its entries are single lines)
    const natural = menu.getBoundingClientRect();
    if (cabeEnPantalla(natural.left, natural.right, pantalla, MARGEN_PANTALLA)) return; // where the page's CSS hangs it, it fits: leave it as it always was (a desktop)
    const derecha = derechaDelMenu({ barraAncho: barra.clientWidth, botonIzq: boton.offsetLeft, botonAncho: boton.offsetWidth, menuAncho: menu.offsetWidth, borde: rb.right, escala: k, pantalla, margen: MARGEN_PANTALLA });
    menu.style.setProperty("right", `${derecha}px`, "important");
  };

  const m: MenuBarra = {
    boton, menu,
    get abierto() { return !menu.hidden; },
    sincronizar() {
      const ver = botonVisible(ocultas());
      if (boton.hidden === ver) boton.hidden = !ver;
      if (!ver && !menu.hidden) m.cerrar(false);
    },
    abrir(porTeclado = false) {
      m.sincronizar();
      if (boton.hidden) return false;
      for (const x of todos) if (x !== m) x.cerrar(false);
      // hang it under its button where the page's CSS puts it; only if that leaves the screen (P8: a phone is 360–412 px wide, the
      // menu 220) hang it right edges together with its button and inside the margins. The bar's own CSS
      // (`#barra-arriba > * { inset: auto !important }`) beats a plain inline `right`, so it goes in with `important` — an inline
      // !important wins over a stylesheet's. Offsets are the bar's own CSS pixels: the UI zoom does not matter.
      menu.hidden = false; boton.setAttribute("aria-expanded", "true"); porTecladoAbierto = porTeclado;
      if (o.hoja) {
        // The bar may register the index shortcuts after the frame was mounted.
        ponerAcceso(menu, "ir-menu-superior");
        const dialog = menu as HTMLDialogElement;
        if (flota) {
          if (!dialog.open) { volver = document.activeElement; dialog.show(); ventanas.abrio(o.id); }
          else ventanas.alFrente(o.id);
        } else dialog.showModal();
      } else colocar();
      if (porTeclado) entradas[visibles()[0]]?.focus({ preventScroll: true });
      return true;
    },
    cerrar(foco = false) {
      if (menu.hidden) return;
      const dentro = menu.contains(document.activeElement);
      if (o.hoja) (menu as HTMLDialogElement).close();
      menu.hidden = true; boton.setAttribute("aria-expanded", "false");
      if (flota) ventanas.cerro(o.id);
      if (foco) {
        const destino = volver instanceof HTMLElement && volver.isConnected && volver !== document.body && volver.getClientRects().length ? volver : boton;
        destino.focus({ preventScroll: true });
      } else if (dentro && menu.contains(document.activeElement)) (document.activeElement as HTMLElement | null)?.blur?.();
      volver = null;
    },
    alternar(porTeclado = false) { if (m.abierto) m.cerrar(porTeclado); else m.abrir(porTeclado); },
  };

  const idCapa = `menu-barra:${boton.id}`;
  if (flota && o.hoja) registrarEnPagina({ id: o.id, idCapa, el: menu, titulo: o.hoja, abierta: () => m.abierto, cerrar: () => m.cerrar(true) });
  else capa({ id: idCapa, rango: RANGO.panel + 3, abierta: () => m.abierto, cerrar: () => m.cerrar(true), el: () => menu });
  boton.addEventListener("pointerdown", (e) => e.stopPropagation()); // not a joystick touch
  boton.addEventListener("click", (e) => { m.alternar(e.detail === 0); if (e.detail > 0) boton.blur(); });
  boton.addEventListener("keydown", (e) => {
    if (teclaDeBoton(e)) e.stopPropagation();
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !m.abierto) { e.preventDefault(); m.abrir(true); }
  });
  for (const t of ["pointerdown", "wheel"]) menu.addEventListener(t, (e) => e.stopPropagation()); // the menu is not the world
  // an entry pressed: the menu folds first (capture, before the entry's own handler opens its thing); a keyboard user
  // keeps the focus on the bar's button, so whatever the entry opens gives it back there
  menu.addEventListener("click", (e) => {
    const entrada = (e.target as Element | null)?.closest?.('[role="menuitem"]');
    if (!entrada) return;
    const teclado = porTecladoAbierto || (e as MouseEvent).detail === 0;
    // Settings restores the focus where it was when it opened: always the bar's button, never the folded entry
    m.cerrar(teclado || entrada.id === "ajustes-abrir");
  }, { capture: true });
  menu.addEventListener("keydown", (e) => {
    // The modal keeps world shortcuts out. Route its own shortcuts through the same buttons as a click.
    if (o.hoja && !e.defaultPrevented && !e.shiftKey && !e.isComposing) {
      const id = teclas.es(e, "menu") ? "ajustes-abrir" : teclas.es(e, "ayuda") ? "teclas-abrir" : null;
      const destino = id && entradas.find((b) => b.id === id && !b.hidden && !b.disabled);
      if (destino) {
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat) destino.click();
        return;
      }
    }
    const actual = entradas.indexOf(document.activeElement as HTMLButtonElement);
    const sig = siguienteEntrada(visibles(), actual, e.key);
    if (sig !== null) { e.preventDefault(); entradas[sig]?.focus(); }
    else if (esTecla(e) && !e.repeat) { e.preventDefault(); m.cerrar(true); }
    else if (e.key === "Tab" && !o.hoja) m.cerrar(false);
    e.stopPropagation(); // keys typed in the menu never walk, jump or open something else
  });
  addEventListener("pointerdown", (e) => { // only a drop-down or a modal sheet folds on an outside press
    if (flota || menu.hidden) return;
    const t = e.target as Node | null;
    if (t && (menu.contains(t) || boton.contains(t))) return;
    m.cerrar(false);
  }, { capture: true });
  if (o.tecla) teclado.escuchar({ id: `menu-barra:${boton.id}`, capa: MUNDO, pulsar: (e) => {
    if (!esTecla(e) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || escribiendo(e)) return;
    if (menu.contains(e.target as Node)) return; // handled above
    if (!m.abierto && o.puedeTecla && !o.puedeTecla(e)) return;
    e.preventDefault();
    m.alternar(true);
  } });
  cadaVisible(() => m.sincronizar(), 500); // an entry that hides (XR, permissions) can hide the whole button
  m.sincronizar();
  todos.push(m);
  return m;
}

/** The top menu as a page of the book: the entries (the real buttons) on the left, the way back to the world on the right. */
function pintarHoja(d: HTMLDialogElement, lista: HTMLElement, titulo: () => string, cerrar: () => void): void {
  const nombre = el("h2"), cierre = el("button", { type: "button", className: "cerrar" }), cuerpo = el("div", { className: "cuerpo" });
  cierre.addEventListener("click", cerrar);
  d.append(el("header", {}, nombre, cierre));
  const { izq, pag } = dosPaginas(cuerpo, "menu-hoja");
  d.append(cuerpo);
  d.addEventListener("cancel", (e) => e.preventDefault()); // Escape belongs to capas.ts
  document.body.appendChild(d);
  vestirMarco(d, { marco: "libro" });
  const rotularAyuda = () => {
    const ayuda = lista.querySelector<HTMLButtonElement>("#teclas-abrir");
    if (ayuda) {
      const nombre = tx("Controls and keys", "Controles y teclas"), k = teclas.etiqueta("ayuda");
      ayuda.querySelector(".solo-lector")?.replaceChildren(nombre);
      ayuda.querySelector("kbd")?.remove();
      if (k) ayuda.append(tecla(k));
      ayuda.title = k ? `${nombre} (${k})` : nombre;
    }
  };
  teclas.alCambiar(rotularAyuda);
  alCambiarIdioma(() => {
    const t = titulo();
    nombre.textContent = t; cierre.setAttribute("aria-label", tx("Close", "Cerrar")); d.setAttribute("aria-label", t);
    lista.setAttribute("aria-label", t);
    rotularAyuda();
    const continuar = () => fila({ icono: "globe-hemisphere-west", nombre: tx("Continue", "Continuar"), va: true, alPulsar: cerrar });
    const vuelta = continuar(); vuelta.classList.add("menu-hoja-vuelta");
    izq.replaceChildren(...cabeza(tx("Preferences", "Preferencias"), t), lista, vuelta);
    pag.replaceChildren(...cabeza("", tx("Menu", "Menú")), nota(tx("Continue to return to the world without changing anything.", "Pulsa Continuar para volver al mundo sin cambiar nada.")), continuar());
  });
}
