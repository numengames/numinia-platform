// U2: ONE owner for «what Escape / back / B do». Everything on the screen that can be closed registers a LAYER; the router
// closes the one on top: highest rank first, equal ranks last-opened first. With no layer open it keeps nothing and tells
// whoever asked (`sinCapas`).
//
//   capas.capa({ id, rango, abierta, cerrar, el? })   a layer (same id replaces): `abierta()` says if it is open
//     el()        its element: a key typed in a box inside it closes it, and focus goes back where it was
//     cede()      a half-done action inside takes this Escape itself (the event goes on to its own listener)
//     sello()     its own «last opened» stamp (`sellar()`), for who already keeps an order (ventanas.ts)
//     pasajera    not a screen to go «back» from (charging a throw): no history entry
//   capas.arriba() / .abiertas() / .cerrarArriba()
//
// B on a flat gamepad reaches here as the Escape key (mando.ts). With the pointer captured or in full screen the FIRST
// Escape is the browser's and never reaches the page.
import { escribiendo } from "./escribiendo.ts";
import { teclado } from "./teclado.ts";
import { esTactil } from "./perfil-aparato.ts"; // U25: the page's one answer to «touch controls or not»

export const RANGO = { tecla: 60, escribir: 50, modal: 45, panel: 40, modo: 30, menu: 20 } as const;
export type Capa = { id: string; rango: number; abierta(): boolean; cerrar(): void; el?(): Element | null | undefined; contiene?(n: unknown): boolean; cede?(): boolean; sello?(): number; pasajera?: boolean };

const capas: (Capa & { desde: number })[] = [];
let contador = 0;
export const sellar = (): number => ++contador;

/** A text field is open for typing (not a range, checkbox or select). */
export function escribeTexto(t: EventTarget | null): boolean {
  const e = t as HTMLElement | null;
  if (!e || typeof e.tagName !== "string") return false;
  if (e.isContentEditable || e.tagName === "TEXTAREA") return true;
  return e.tagName === "INPUT" && /^(?:text|search|number|email|url|tel|password)$/.test((e as HTMLInputElement).type);
}

/** Stamps the layers that opened since the last look, so equal ranks close last-opened first. */
function sincronizar(): void {
  for (const c of capas) {
    if (!c.abierta()) c.desde = 0;
    else if (c.sello) c.desde = c.sello() || c.desde || sellar();
    else if (c.desde === 0) c.desde = sellar();
  }
}

export function registrar(c: Capa): Capa {
  if (capas.some((x) => x.id === c.id)) throw new Error(`capas: «${c.id}» ya está registrada`); // i18n-ok: developer error
  capas.push({ ...c, desde: 0 });
  return c;
}
// Hand-built windows use hidden instead of dialog.open. Let the window manager stack them without a circular import.
let apilar: ((c: Capa, el: HTMLElement) => void) | undefined;
export function alMontarSuelta(f: typeof apilar): void { apilar = f; }

/** `registrar` for the page's own pieces: mounting one again replaces its layer. */
export function capa(c: Capa): Capa {
  if (apilar && (c.id === "lectura" || c.id === "cerradura") && c.el) {
    const el = c.el();
    if (el instanceof HTMLElement) { apilar(c, el); return c; }
  }
  const i = capas.findIndex((x) => x.id === c.id);
  if (i >= 0) capas.splice(i, 1);
  // Desktop chat is a window, even when focus moves to the bar: both Escape and gamepad B use the opening order.
  if (c.id === "chat" && c.el?.()?.matches?.(".comunicacion")) return registrar({ ...c, rango: RANGO.panel });
  return registrar(c);
}
const orden = (a: { rango: number; desde: number }, b: { rango: number; desde: number }) => b.rango - a.rango || b.desde - a.desde;
function enOrden(): (Capa & { desde: number })[] {
  sincronizar();
  return capas.filter((c) => c.desde > 0).sort(orden);
}
export function abiertas(): string[] { return enOrden().map((c) => c.id); }
export function arriba(): Capa | null { return enOrden()[0] ?? null; }

const focos: HTMLElement[] = []; // the last controls the keyboard stood on
/** Closes `c`; if the focus was inside it, it goes back to the last control focused outside. */
function cerrarCapa(c: Capa): void {
  const el = c.el?.();
  const dentro = !!el && typeof document !== "undefined" && el.contains(document.activeElement);
  c.cerrar();
  if (!dentro) return;
  setTimeout(() => {
    const a = document.activeElement;
    if (a && a !== document.body && !el.contains(a)) return; // the layer put it somewhere itself
    focos.findLast((x) => x.isConnected && !el.contains(x) && x.getClientRects().length > 0)?.focus({ preventScroll: true });
  }, 0);
}
export function cerrarArriba(): boolean { const c = arriba(); if (!c) return false; cerrarCapa(c); return true; }

/** A native dialog as a layer. `cerrar` goes through close() so the dialog's own «close» listeners run. */
export function vigilar(dialog: HTMLDialogElement, rango: number = RANGO.panel, id: string = dialog.id): Capa {
  return registrar({ id, rango, abierta: () => dialog.open, cerrar: () => dialog.close(), el: () => dialog });
}

let vacio: (() => void) | null = null;
/** What an Escape with no layer open does (the page's game menu). It runs after the other listeners, and only if none took it. */
export function sinCapas(f: (() => void) | null): void { vacio = f; }

/** What the keyboard does with Escape, and the only place that decides it. */
function alEscape(e: KeyboardEvent): boolean | void {
  if ((e.code !== "Escape" && e.key !== "Escape") || e.isComposing) return;
  const lista = enOrden();
  if (!lista.length) { if (!e.repeat && !escribiendo(e)) setTimeout(() => { if (!e.defaultPrevented) vacio?.(); }, 0); return; }
  // typing: only the layer the box is in may close; a box outside every layer keeps its Escape
  const top = escribiendo(e) ? lista.find((c) => c.contiene?.(e.target) ?? c.el?.()?.contains(e.target as Node)) : lista[0];
  if (!top || top.cede?.()) return;
  e.preventDefault(); e.stopImmediatePropagation(); // nobody else reacts to this Escape
  if (!e.repeat) cerrarCapa(top);
  return true;
}

/** Escape inside an editor that keeps the whole keyboard, so the router never hears it (autor-input.ts). `cancelar` drops a
 *  half-done action and keeps the dialog; without one the dialog's own «cancel» runs. A held key closes nothing more.
 *  True = the key was Escape. */
export function escapeDeEditor(e: KeyboardEvent, cancelar: (() => void) | null): boolean {
  if (e.key !== "Escape") return false;
  if (e.repeat) e.preventDefault();
  else if (cancelar) { e.preventDefault(); cancelar(); }
  return true;
}

// Every modal <dialog> of the page is one layer: Escape on it stays the browser's (`cede`); back closes the last one.
const conDueno = (d: Element): boolean => capas.some((c) => c.id !== "modal" && c.abierta() && (c.contiene?.(d) || c.el?.()?.contains(d)));
const modales = (): HTMLDialogElement[] => typeof document === "undefined" || !document.querySelectorAll ? [] : [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")].filter((d) => !conDueno(d));
capa({ id: "modal", rango: RANGO.modal, abierta: () => modales().length > 0, cede: () => true,
  cerrar: () => { const d = modales().at(-1); if (d && d.dispatchEvent(new Event("cancel", { cancelable: true }))) d.close(); } });

// ---- «atrás» on a phone: one history entry of ours per open layer; each back consumes one and closes the top layer. With
// nothing open the spare entries are dropped, so the next back leaves. Only on touch screens (`?atras` forces it). ----
function montarAtras(): void {
  if (!esTactil() && !new URLSearchParams(location.search).has("atras")) return;
  let puestas = 0, saltando = false, pendiente = 0;
  const cuantas = () => enOrden().filter((c) => !c.pasajera).length;
  const poner = () => {
    pendiente = 0;
    for (let n = cuantas(); puestas < n; puestas++) try { history.pushState({ numinia: "capa" }, ""); } catch { return; }
  };
  const mirar = () => { pendiente ||= setTimeout(poner, 60) as unknown as number; };
  for (const t of ["pointerup", "click"]) addEventListener(t, mirar, { capture: true });
  teclado.escuchar({ id: "capas:atras", capa: RANGO.tecla, captura: true, soltar: () => mirar() });
  // layers that open later (a lazy piece, the server's answer)
  new MutationObserver(mirar).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "open"] });
  addEventListener("popstate", () => {
    if (saltando) { saltando = false; return; }
    if (!puestas) return;
    puestas--;
    const c = enOrden().find((x) => !x.pasajera);
    if (c) { cerrarCapa(c); mirar(); } // a layer with several steps gets its entry again
    else if (puestas) { saltando = true; history.go(-puestas); puestas = 0; }
  });
}

let montado = false;
/** Install the router (once, before any other key listener). Capture phase on the window. */
export function montarCapas(): void {
  if (montado) return;
  montado = true;
  teclado.escuchar({ id: "capas:escape", capa: RANGO.tecla, prioridad: 1, captura: true, enCampo: true, pulsar: alEscape });
  // stamp what each press opened, before the next one
  addEventListener("pointerdown", () => sincronizar(), { capture: true });
  teclado.escuchar({ id: "capas:sello", capa: RANGO.tecla, captura: true, enCampo: true, pulsar: () => sincronizar() });
  addEventListener("focusin", (e) => { const x = e.target as HTMLElement; if (x.matches?.(":focus-visible")) { focos.push(x); if (focos.length > 8) focos.shift(); } }, { capture: true });
  montarAtras();
}

// the page's `escribiendo` stays the rule for every OTHER key; re-exported so a listener needs one import
export { escribiendo };
