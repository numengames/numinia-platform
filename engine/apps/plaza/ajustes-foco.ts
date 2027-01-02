// The keyboard focus of the settings window: Tab goes round inside it (Escape, the menu key and the close button are the ways
// out), and on closing the focus goes back to what opened it, or to the nearest thing still on screen.

// A surface that opens Settings and wants it back (the game menu) arms a return: the header names it while it stands.
let destino: (() => string) | null = null;
/** Where closing Settings goes back to, in the current language. "" = no return is armed. */
export const destinoDeVuelta = (): string => destino?.() ?? "";

export type Vuelta = {
  /** The settings window, and the gear every other door presses. */
  ventana: EventTarget & { open: boolean }; puerta: EventTarget | null;
  pagina: EventTarget;
  /** Asks for the window; it may open now, later, or never (its download failed). */
  abrir(): void;
  nombre(): string;
  /** Listens to key presses ahead of everyone; returns how to stop. */
  teclas(pulsar: (e: KeyboardEvent) => void): () => void;
  esMenu(e: KeyboardEvent): boolean;
  volver(): void;
};
/** Comes back once, when the window closes. Dropped by the «menu» key, the frame's own doors and any control marked `data-sale-de-ajustes` (they leave for elsewhere) and,
 * while the window is not up, by any other key, press or gear click: a failed download leaves nothing behind.
 * Returns how to drop it. */
export function armarVuelta(v: Vuelta): () => void {
  const espera = new AbortController(), signal = espera.signal;
  let dejarTeclas = (): void => {};
  const olvidar = (): void => {
    if (signal.aborted) return;
    espera.abort(); dejarTeclas();
    if (destino === v.nombre) destino = null;
  };
  destino = v.nombre;
  dejarTeclas = v.teclas((e) => { if (!e.repeat && (!v.ventana.open || v.esMenu(e))) olvidar(); });
  v.pagina.addEventListener("pointerdown", () => { if (!v.ventana.open) olvidar(); }, { capture: true, signal });
  v.ventana.addEventListener("click", (e) => { if ((e.target as Element).closest?.("[data-sale-de-ajustes], .mc-volver, .mc-puerta")) olvidar(); }, { capture: true, signal });
  v.ventana.addEventListener("close", () => { if (!v.ventana.open) { olvidar(); v.volver(); } }, { signal });
  v.abrir();
  v.puerta?.addEventListener("click", () => { if (!v.ventana.open) olvidar(); }, { capture: true, signal }); // after our own press
  return olvidar;
}

const ENFOCABLES = "button, input, select, textarea, a[href], [tabindex]";

/** Where Tab must be sent by hand: from the last control to the first and back. null = the browser does it well itself.
 * `i` is the control in use, -1 when it is none of them (the title, which takes the focus on opening). */
export function saltoDeTab(total: number, i: number, atras: boolean): number | null {
  if (total <= 0) return null;
  if (atras) return i <= 0 ? total - 1 : null;
  return i === total - 1 ? 0 : null;
}

/** On screen and able to take the focus: a folded menu entry or a closed window is not. */
export const aLaVista = (el: HTMLElement | null | undefined): el is HTMLElement => !!el && el.isConnected && el.getClientRects().length > 0;

/** Tab inside `dlg`: wraps at both ends. Returns true when it moved the focus itself. */
export function retenerTab(dlg: HTMLElement, e: KeyboardEvent): boolean {
  if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey) return false;
  const todos = [...dlg.querySelectorAll<HTMLElement>(ENFOCABLES)].filter((x) => x.tabIndex >= 0 && !(x as HTMLButtonElement).disabled && aLaVista(x));
  const sig = saltoDeTab(todos.length, todos.indexOf(document.activeElement as HTMLElement), e.shiftKey);
  if (sig === null) return false;
  e.preventDefault(); todos[sig].focus();
  return true;
}
