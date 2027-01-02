// tip: the engine's ONE tooltip (DOM part; the geometry is tip-logica.ts, the look tip.css). It replaces the native `title`
// of icon buttons: a control that wants it carries `data-tip="its name"` (and an aria-label with the same words; the tip
// never replaces the accessible name). One delegated listener set on the document, one <div role="tooltip"> built on first use.
//
//  · shows on mouse hover (pointerType mouse) AND on keyboard focus (:focus-visible); never on touch; Esc, leaving,
//    scrolling, resizing and pressing the control close it. Esc is not swallowed: a panel's own Escape still runs;
//  · the same control keeps its place while shown; if its `data-tip` changes (another language, another state) the text
//    is updated in place;
//  · `aria-describedby` points at the bubble only while it shows and only when its words differ from the accessible name
//    (otherwise a screen reader would say the name twice);
//  · it is a popover (top layer) so it also draws over a modal <dialog> (the lists window); where popovers are missing it
//    is a fixed element of the body.
// Nothing here runs per frame: only events. `montarTip()` is safe to call from several modules (once per document).
import { colocarTip, DIAGONAL, hayQueDescribir, RETARDO_MS, textoDelTip } from "./tip-logica.ts";

void import("./tip-estilo.ts").catch(() => null); // the look (tip.css) is a side chunk; under node there is no CSS and it does not matter

const SEL = "[data-tip]";
const MONTADOS = new WeakSet<object>();

type Gancho = (e: Event) => void;

/** Mounts the tooltip on `doc` (default: the page). Returns what unmounts it, or null when there is no document (node) or it was already mounted. */
export function montarTip(doc: Document | undefined = typeof document === "undefined" ? undefined : document, win: Window | undefined = typeof window === "undefined" ? undefined : window): (() => void) | null {
  if (!doc || !win || typeof doc.addEventListener !== "function" || MONTADOS.has(doc)) return null;
  MONTADOS.add(doc);
  let burbuja: HTMLElement | null = null;
  let actual: HTMLElement | null = null;
  let tocando = false;
  let temporizador: number | undefined;
  const Vigilante = (win as Window & { MutationObserver?: typeof MutationObserver }).MutationObserver; // the window of a page has it; a stub window may not
  const vigila = typeof Vigilante === "function" ? new Vigilante(() => { if (actual) pintar(actual); }) : null;

  const disparador = (e: Event): HTMLElement | null => {
    const t = e.target as Element | null;
    return t && typeof t.closest === "function" ? t.closest<HTMLElement>(SEL) : null;
  };
  const nodo = (): HTMLElement => {
    if (burbuja) return burbuja;
    const b = doc.createElement("div");
    b.className = "tip-motor"; b.id = "tip-motor";
    b.setAttribute("role", "tooltip"); b.setAttribute("popover", "manual"); b.setAttribute("data-visible", "false");
    doc.body.append(b);
    burbuja = b;
    return b;
  };
  const abrirCapaSuperior = (b: HTMLElement): void => {
    // shown again each time: the top layer is a stack, and the lists window (a modal dialog) must stay below the bubble
    try {
      if (typeof b.showPopover !== "function") return;
      if (b.matches(":popover-open")) b.hidePopover();
      b.showPopover();
    } catch { /* no popover support: the fixed body element is what shows */ }
  };
  const cerrarCapaSuperior = (b: HTMLElement): void => {
    try { if (typeof b.hidePopover === "function" && b.matches(":popover-open")) b.hidePopover(); } catch { /* nothing to close */ }
  };
  const ocultar = (): void => {
    win.clearTimeout(temporizador);
    vigila?.disconnect();
    if (actual) actual.removeAttribute("aria-describedby");
    actual = null;
    if (burbuja) { burbuja.setAttribute("data-visible", "false"); cerrarCapaSuperior(burbuja); }
  };
  const pintar = (el: HTMLElement): void => { // an arrow, not a hoisted function: it keeps the `doc` / `win` narrowing of the guard above
    const texto = textoDelTip(el);
    if (!texto) return ocultar();
    const b = nodo();
    const yaVisible = b.getAttribute("data-visible") === "true";
    b.textContent = texto;
    b.style.left = "0px"; b.style.top = "0px";
    if (!yaVisible) abrirCapaSuperior(b);
    const r = el.getBoundingClientRect();
    const medida = { width: b.offsetWidth, height: b.offsetHeight };
    const ventana = { width: doc.documentElement.clientWidth, height: win.innerHeight };
    let sitio = colocarTip(r, medida, ventana);
    // Keep the other row, optional skills and contextual prompt readable while inspecting a slot.
    if (el.dataset?.barraHueco !== undefined && !sitio.below) {
      for (const pieza of [el.closest("#barra-huecos"), doc.getElementById("habilidades"), doc.getElementById("interactuar")]) {
        const caja = pieza?.getBoundingClientRect();
        if (!caja?.width || caja.top > r.top) continue;
        if (sitio.left - DIAGONAL >= caja.right || sitio.left + medida.width <= caja.left) continue;
        if (sitio.top >= caja.bottom || sitio.top + medida.height + DIAGONAL <= caja.top) continue;
        sitio = colocarTip({ left: r.left, right: r.right, top: caja.top, bottom: r.bottom }, medida, ventana);
      }
    }
    b.toggleAttribute("data-abajo", sitio.below);
    b.style.left = `${Math.round(sitio.left)}px`; b.style.top = `${Math.round(sitio.top)}px`;
    if (hayQueDescribir(texto, el.getAttribute("aria-label"))) el.setAttribute("aria-describedby", b.id); else el.removeAttribute("aria-describedby");
    b.setAttribute("data-visible", "true");
  };
  const mostrar = (el: HTMLElement): void => {
    if (!textoDelTip(el)) return;
    if (actual === el && burbuja?.getAttribute("data-visible") === "true") return; // the same control does not move the bubble
    win.clearTimeout(temporizador);
    vigila?.disconnect();
    actual?.removeAttribute("aria-describedby");
    actual = el;
    vigila?.observe(el, { attributes: true, attributeFilter: ["data-tip", "aria-label"] });
    if (el.dataset?.barraHueco !== undefined) {
      const habilidades = doc.getElementById("habilidades");
      if (habilidades) vigila?.observe(habilidades, { attributeFilter: ["hidden"] });
    }
    if (RETARDO_MS > 0) temporizador = win.setTimeout(() => { if (actual === el) pintar(el); }, RETARDO_MS); else pintar(el);
  };
  const viva = (): boolean => !!actual && actual.isConnected !== false;
  const sigueEnPagina = (): void => { if (actual && !viva()) ocultar(); };
  const visibleConTeclado = (el: HTMLElement): boolean => { try { return el.matches(":focus-visible"); } catch { return true; } };

  const gan: [string, Gancho, (boolean | AddEventListenerOptions)?][] = [
    ["pointerdown", (e) => { tocando = (e as PointerEvent).pointerType !== "mouse"; if (disparador(e)) ocultar(); }, true], // pressing opens something: the tip gives way
    ["pointerover", (e) => { sigueEnPagina(); if ((e as PointerEvent).pointerType !== "mouse") return; const el = disparador(e); if (el) mostrar(el); }],
    ["pointerout", (e) => {
      if ((e as PointerEvent).pointerType !== "mouse") return;
      const el = disparador(e), a = (e as PointerEvent).relatedTarget as Node | null;
      if (el && !(a && el.contains(a)) && !visibleConTeclado(el)) ocultar();
    }],
    ["focusin", (e) => { if (tocando) return; const el = disparador(e); if (el && visibleConTeclado(el)) mostrar(el); else ocultar(); }],
    ["focusout", (e) => { if (disparador(e)) ocultar(); }],
    ["keydown", (e) => { tocando = false; sigueEnPagina(); if ((e as KeyboardEvent).key === "Escape") ocultar(); }, true],
    ["click", () => { win.setTimeout(() => { tocando = false; }, 0); }],
  ];
  for (const [n, f, o] of gan) doc.addEventListener(n, f, o);
  const alVentana: Gancho = () => ocultar();
  win.addEventListener("scroll", alVentana, { passive: true, capture: true });
  win.addEventListener("resize", alVentana);
  return () => {
    for (const [n, f, o] of gan) doc.removeEventListener(n, f, o);
    win.removeEventListener("scroll", alVentana, true);
    win.removeEventListener("resize", alVentana);
    ocultar(); burbuja?.remove(); burbuja = null; MONTADOS.delete(doc);
  };
}
