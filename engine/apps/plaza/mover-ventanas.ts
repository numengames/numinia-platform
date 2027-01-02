// mover-ventanas: every window and panel of the page can be moved by dragging it, with the mouse, a pen or a finger. One set of
// listeners for the whole page: a panel needs no code of its own. The windows with a kept spot (arrastrar.ts) keep their own drag
// on a computer; here go the rest of them, and those same ones on a phone, where they are sheets.
//   Grabbed by: the title or the top strip of a window; anywhere that is not a control in a small panel. Double click = back home.
// The move is the CSS `translate` property, apart from the `transform`/`inset` each panel uses to place itself. It lasts while the
// page is open; a change of the window's size puts everything back.

/** Panels that are not a <dialog> nor role=dialog. */
const PANELES = [".ventana-caja", ".ventana-lectura", ".cond-panel", "#libro", "#dialogo", "#mapa-grande", "#ajustes", "#ancestros-panel", "#canasta-hud", "#colocar-barra", "#consola-ia",
  "#dardos-unirse", "#dardos-hud", "#espacios-panel", "#espejo-ficha", "#evaluacion", "#resultados-clase", "#graboso-hud", "#graboso-video", "#musica-panel", "#pantalla-vista", "#pesca-hud",
  "#sucesos-panel", "#panel-construir", "#panel-director", "#contadores-panel", "#dados-carta", "#dados-torre", "#editar-ui", "#editar-barra", "#gente-tarjeta", "#ficha-objeto", "#mision-ahora", "#mision-seguida",
  "#video-mandos", "#video-pantalla", "#voz-qa", "#minimapa", "#chat", "#hud", "#hoja-msg", "#visor-doc", "#ar-elegir", "#convocatorias", "#guia-voz", "#ver-ia"].join(",");
const CAJAS = `dialog,[role="dialog"],${PANELES}`;
const CONTROLES = "button,a,input,select,textarea,label,summary,option,video,audio,iframe,canvas,[contenteditable],[draggable=\"true\"],[role=\"button\"],[role=\"slider\"],[role=\"tab\"],[role=\"option\"],[role=\"menuitem\"],[role=\"separator\"]";
/** Small panels that are nearly all buttons: these are dragged by their buttons too (a press that does not move is still a click). */
const DE_BOTONES = "#chat,#minimapa,#dardos-unirse", ESCRIBIR = "input,select,textarea,[contenteditable]";
const CABEZA = "header,h1,h2,h3,.asa-arrastre";
/** How far the pointer goes before a press is a drag (px), the strip at the top that grabs, up to what height a panel is grabbed anywhere, and what always stays on screen. */
export const UMBRAL = 6, FRANJA = 48, PEQUENO = 220, QUEDA = 64;

/** Controls drawn outside their panel's box (the phone's north-up button, mapa.css): a drag keeps them on the screen too. */
const SALIENTES = "#minimapa-norte";

type Rect = { left: number; top: number; width: number; height: number };
/** How far such a control sticks out of its box, left and below (px). */
type Saliente = { izq: number; abajo: number };
export function saliente(r: Rect, s: Rect | undefined): Saliente {
  if (!s?.width) return { izq: 0, abajo: 0 }; // none, or hidden
  return { izq: Math.max(0, r.left - s.left), abajo: Math.max(0, s.top + s.height - r.top - r.height) };
}
/** The step a box may take: its top never leaves the screen, at least `QUEDA` px of it stay in sight, and what sticks out of it stays whole. Pure. */
export function pasoPosible(r: Rect, dx: number, dy: number, v: { w: number; h: number }, s: Saliente = { izq: 0, abajo: 0 }): { dx: number; dy: number } {
  const entre = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
  const x = entre(r.left + dx, s.izq || QUEDA - r.width, v.w - QUEDA), y = entre(r.top + dy, 0, Math.max(0, v.h - Math.max(QUEDA, s.abajo && r.height + s.abajo)));
  return { dx: x - r.left, dy: y - r.top };
}

/** While «Edit interface» is open its frames are the editor's to move (it keeps the spot); this drag would only shift them until the page closes. The editor's own panel and bar still drag here. Pure. */
export const cedeAlEditor = (html: Pick<Element, "classList">, t: Pick<Element, "closest">): boolean => html.classList.contains("editando-ui") && !t.closest("#editar-ui,#editar-barra");

type Agarre = { caja: HTMLElement; asa: boolean; id: number; x: number; y: number; r: Rect; sale: Saliente; tx: number; ty: number; escala: number; mueve: boolean };

export function montarMoverVentanas(w: Window & typeof globalThis = window): void {
  const doc = w.document, movidas = new Set<HTMLElement>();
  const css = doc.createElement("style");
  css.textContent = `:is(${CAJAS}) > header, :is(dialog,[role="dialog"]) > :is(h1,h2) { cursor: grab; }
.moviendo, .moviendo * { cursor: grabbing !important; user-select: none !important; -webkit-user-select: none !important; }`;
  doc.head.append(css);
  let a: Agarre | null = null, tragarClic = 0;
  const de = (c: HTMLElement): [number, number] => { const [x, y] = (c.style.translate || "0px 0px").split(" ").map(parseFloat); return [x || 0, y || 0]; };
  const soltar = (): void => { if (a?.mueve) { a.caja.classList.remove("moviendo"); tragarClic = performance.now() + 80; } a = null; };
  const casa = (c: HTMLElement): void => { c.style.removeProperty("translate"); movidas.delete(c); };
  /** Something between the press and the panel that scrolls (the chat's messages): the finger is for that. */
  const enLista = (t: Element, caja: HTMLElement): boolean => {
    for (let n: Element | null = t; n && n !== caja; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(w.getComputedStyle(n).overflowY)) return true;
    return false;
  };

  /** The panel a press at this point would move, or null: a control, the text of a tall window, a veil over the whole page. */
  const agarrar = (e: MouseEvent): { caja: HTMLElement; asa: boolean; r: DOMRect } | null => {
    const t = e.target as Element | null;
    if (e.button !== 0 || !t?.closest || cedeAlEditor(doc.documentElement, t)) return null;
    const caja = t.closest<HTMLElement>(CAJAS);
    if (!caja || t.closest(caja.matches(DE_BOTONES) ? ESCRIBIR : CONTROLES)) return null;
    const r = caja.getBoundingClientRect(), dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!dentro || (r.width >= w.innerWidth - 2 && r.height >= w.innerHeight - 2)) return null; // a dialog's backdrop, or a veil
    if (t === caja && (e.offsetX > caja.clientWidth || e.offsetY > caja.clientHeight)) return null; // its scroll bar
    const cabeza = t.closest(CABEZA), asa = t.closest(".asa-arrastre");
    if (!(r.height <= PEQUENO || e.clientY - r.top <= FRANJA || (cabeza && caja.contains(cabeza) && e.clientY - r.top <= FRANJA * 2))) return null;
    if (!cabeza && enLista(t, caja)) return null;
    if (!asa && caja.querySelector(".asa-arrastre")) return null; // it has a handle of its own (arrastrar.ts)
    return { caja, asa: !!asa, r };
  };

  w.addEventListener("pointerdown", (e) => {
    if (a) { if (e.pointerId !== a.id) soltar(); return; } // a second finger: it is a pinch, not a drag
    const g = agarrar(e);
    if (!g) return;
    const [tx, ty] = de(g.caja);
    a = { ...g, sale: saliente(g.r, g.caja.querySelector(SALIENTES)?.getBoundingClientRect()), id: e.pointerId, x: e.clientX, y: e.clientY, tx, ty, escala: (g.caja as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom || 1, mueve: false };
  }, true);
  w.addEventListener("pointermove", (e) => {
    if (!a || e.pointerId !== a.id) return;
    const dx = e.clientX - a.x, dy = e.clientY - a.y;
    if (!a.mueve) {
      if (Math.hypot(dx, dy) < UMBRAL) return;
      if (a.asa && a.caja.classList.contains("arrastrando")) { a = null; return; } // arrastrar.ts has this one
      a.mueve = true; a.caja.classList.add("moviendo"); movidas.add(a.caja);
      try { a.caja.setPointerCapture(a.id); } catch { /* the drag still follows while the pointer stays on the page */ }
    }
    const p = pasoPosible(a.r, dx, dy, { w: w.innerWidth, h: w.innerHeight }, a.sale);
    a.caja.style.translate = `${Math.round(a.tx + p.dx / a.escala)}px ${Math.round(a.ty + p.dy / a.escala)}px`;
    e.stopPropagation();
  }, true);
  w.addEventListener("pointerup", (e) => { if (e.pointerId === a?.id) soltar(); }, true);
  w.addEventListener("pointercancel", (e) => { if (e.pointerId === a?.id) soltar(); }, true);
  // a finger on the handle moves the window: the page must not take it as a scroll (which would cancel the pointer)
  w.addEventListener("touchmove", (e) => { if (a && e.cancelable) e.preventDefault(); }, { capture: true, passive: false });
  w.addEventListener("selectstart", (e) => { if (a) e.preventDefault(); }, true);
  w.addEventListener("click", (e) => { if (performance.now() < tragarClic) { e.stopPropagation(); e.preventDefault(); } tragarClic = 0; }, true); // the end of a drag is not a click
  w.addEventListener("dblclick", (e) => { const g = agarrar(e); if (g && movidas.has(g.caja)) casa(g.caja); }, true);
  w.addEventListener("resize", () => { for (const c of [...movidas]) if (c !== a?.caja) casa(c); });
}
