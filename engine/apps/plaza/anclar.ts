// anclar (11-11; 2026-12-09: never over the person, a shorter card before crossing to the other side): a box that stays beside someone in the world (the person talking to you, the one who gave your quest),
// and never covers another panel. Every frame while shown: their head on the screen → the first free spot around them (right,
// left, above, below; the side away from the centre first, where your own character stands), kept inside the window. When no spot
// is free it takes the one that covers least. Phones keep their own bottom sheets (nothing here runs on a coarse pointer).
export type Caja = { x: number; y: number; w: number; h: number };
const HUECO = 56, MARGEN = 16;

/** Panels a box beside someone must not cover (the visible ones only; the box itself is skipped). */
export const OCUPADOS = ["#hud-personaje", "#barra-arriba", "#mision-seguida", "#misiones", "#reloj", "#objetivo", "#minimapa", "#libro", "#dialogo", "#mision-ahora",
  "#panel-construir", "#dock-construir", "#acciones", "#chat", "#microfono", "#inventario-abrir", ".panel-j5[open]", "#ficha-objeto", "#interactuar", "#avisos-pila", "#habilidades"];

const corta = (a: Caja, b: Caja): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** The rectangle of the person a box stands beside, from their head `p` on the screen: the head ±30 px wide, from 40 px above
 * the head to 140 px below it. A box beside them never cuts it (INFORME-misiones-sitio H1). */
export const rectPersona = (p: { x: number; y: number }): Caja => ({ x: p.x - 30, y: p.y - 40, w: 60, h: 180 });

type Talla = { w: number; h: number };
type Ventana = { w: number; h: number };

/** One try at placing a box of size `t` beside `p` on the given sides (+1 right, -1 left; the plain spot and the slide along each
 * side). Returns a spot that covers no panel and not the person, or null. «Above» and «below» count only with the first side
 * of the list (they are the preferred side's fallback) and only when they do not cut the person's rectangle. */
function intentar(p: { x: number; y: number }, t: Talla, ventana: Ventana, ocupado: readonly Caja[], lados: readonly number[], arribaAbajo: boolean): { x: number; y: number } | null {
  const dentro = (x: number, y: number): Caja => ({ x: Math.round(Math.min(Math.max(x, MARGEN), ventana.w - MARGEN - t.w)), y: Math.round(Math.min(Math.max(y, MARGEN), ventana.h - MARGEN - t.h)), w: t.w, h: t.h });
  const persona = rectPersona(p);
  const libre = (c: Caja): boolean => corta(c, persona) === 0 && ocupado.every((o) => corta(c, o) === 0);
  const plano: Caja[] = lados.map((l) => (l > 0 ? dentro(p.x + HUECO, p.y - 40) : dentro(p.x - HUECO - t.w, p.y - 40)));
  if (arribaAbajo) plano.push(dentro(p.x - t.w / 2, p.y - HUECO - t.h), dentro(p.x - t.w / 2, p.y + HUECO * 2));
  for (const c of plano) if (libre(c)) return { x: c.x, y: c.y };
  // A big box (the quest card, 2026-12-07) rarely fits the plain spots: slide it along its side, further from the person
  // and up or down past the panels in the way, and take the free spot that moves least. Still beside them, never over them.
  const ys = [p.y - 40, ...ocupado.flatMap((o) => [o.y + o.h + 8, o.y - t.h - 8])];
  for (const lado of lados) {
    const x0 = lado > 0 ? p.x + HUECO : p.x - HUECO - t.w, xs = [x0, ...ocupado.map((o) => (lado > 0 ? o.x + o.w + 8 : o.x - t.w - 8)), lado > 0 ? ventana.w - MARGEN - t.w : MARGEN];
    const libres = xs.filter((x) => (lado > 0 ? x >= x0 : x <= x0)).flatMap((x) => ys.map((y) => dentro(x, y)))
      .filter((c) => (lado > 0 ? c.x >= p.x + HUECO / 2 : c.x + c.w <= p.x - HUECO / 2) && libre(c));
    if (libres.length) {
      const d = (c: Caja): number => Math.abs(c.x - x0) + Math.abs(c.y - (p.y - 40));
      const c = libres.reduce((a, b) => (d(b) < d(a) ? b : a));
      return { x: c.x, y: c.y };
    }
  }
  return null;
}

/** Where a box of size `t` goes beside a point `p` (screen px), avoiding `ocupado` and the person at `p`. Pure, for tests. */
export function sitioLibre(p: { x: number; y: number }, t: Talla, ventana: Ventana, ocupado: readonly Caja[]): { x: number; y: number } {
  const hacia = p.x >= ventana.w / 2 ? [1, -1] : [-1, 1];
  const s = intentar(p, t, ventana, ocupado, hacia, true);
  if (s) return s;
  // nothing is free: the plain spot that covers least (the person counts as a panel)
  const todos = [...ocupado, rectPersona(p)];
  const dentro = (x: number, y: number): Caja => ({ x: Math.round(Math.min(Math.max(x, MARGEN), ventana.w - MARGEN - t.w)), y: Math.round(Math.min(Math.max(y, MARGEN), ventana.h - MARGEN - t.h)), w: t.w, h: t.h });
  const derecha = dentro(p.x + HUECO, p.y - 40), izquierda = dentro(p.x - HUECO - t.w, p.y - 40);
  const arriba = dentro(p.x - t.w / 2, p.y - HUECO - t.h), abajo = dentro(p.x - t.w / 2, p.y + HUECO * 2);
  const orden = p.x >= ventana.w / 2 ? [derecha, izquierda, arriba, abajo] : [izquierda, derecha, arriba, abajo];
  let mejor = orden[0], menos = Infinity;
  for (const c of orden) {
    const tapa = todos.reduce((a, o) => a + corta(c, o), 0);
    if (tapa < menos) { menos = tapa; mejor = c; }
  }
  return { x: mejor.x, y: mejor.y };
}

/** Like `sitioLibre` for a box that has a shorter form (the quest card with its prizes on one line, class «corta»). Order, all
 * without covering a panel or the person: the side away from the centre at full size, the same side shortened, only then the
 * other side (full, then shortened). When nothing is free it falls back to `sitioLibre` with the shortened size. Pure. */
export function colocar(p: { x: number; y: number }, tallas: { normal: Talla; corta?: Talla }, ventana: Ventana, ocupado: readonly Caja[]): { x: number; y: number; corta: boolean } {
  const hacia = p.x >= ventana.w / 2 ? [1, -1] : [-1, 1];
  const formas: { t: Talla; corta: boolean }[] = [{ t: tallas.normal, corta: false }];
  if (tallas.corta) formas.push({ t: tallas.corta, corta: true });
  for (const lados of [[hacia[0]], [hacia[1]]]) {
    for (const f of formas) {
      const s = intentar(p, f.t, ventana, ocupado, lados, lados[0] === hacia[0]);
      if (s) return { ...s, corta: f.corta };
    }
  }
  const ultima = formas[formas.length - 1];
  return { ...sitioLibre(p, ultima.t, ventana, ocupado), corta: ultima.corta };
}

/** Keeps `caja` beside `donde()` every frame while `activo()`; adds the class «anclado» and the CSS variables --dlg-x / --dlg-y.
 * A box with a shorter form gets the class «corta» when the full one does not fit beside the person without covering a panel.
 * `quieto()` true = the box has a spot of its own (the player dragged it, or the world fixed one: arrastrar.ts): it stops following,
 * leaves its classes as they are and does no more work until `seguir()` is called again. */
export function anclar(caja: HTMLElement, donde: () => { x: number; y: number } | null, activo: () => boolean, quieto: () => boolean = () => false): { seguir(): void } {
  let siguiendo = false;
  const ocupados = (): Caja[] => [...document.querySelectorAll<HTMLElement>(OCUPADOS.join(","))]
    .filter((e) => e !== caja && !caja.contains(e) && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden")
    .map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })
    .filter((r) => r.w > 0 && r.h > 0);
  // both sizes of the box (full and shortened) are measured again only when its content changes: no work per frame otherwise
  let tallas: { normal: Talla; corta: Talla } | null = null, recuerdo = "", vista = { w: 0, h: 0 };
  new MutationObserver(() => { tallas = null; }).observe(caja, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["data-ficha", "hidden"] });
  const medir = (): { normal: Talla; corta: Talla } => {
    const estaba = caja.classList.contains("corta");
    caja.classList.remove("corta"); const normal = { w: caja.offsetWidth, h: caja.offsetHeight };
    caja.classList.add("corta"); const corta = { w: caja.offsetWidth, h: caja.offsetHeight };
    if (!estaba) caja.classList.remove("corta");
    return { normal, corta };
  };
  return {
    seguir(): void {
      if (siguiendo || matchMedia("(pointer: coarse)").matches) return;
      siguiendo = true;
      const paso = (): void => {
        if (!activo() || caja.hidden) { siguiendo = false; recuerdo = ""; caja.classList.remove("anclado", "corta"); return; }
        if (quieto()) { siguiendo = false; recuerdo = ""; caja.classList.remove("anclado"); return; }
        const p = donde();
        if (p) {
          const ventana = { w: innerWidth, h: innerHeight };
          if (ventana.w !== vista.w || ventana.h !== vista.h) { vista = ventana; tallas = null; } // its height follows the window
          tallas ??= medir();
          const ocupado = ocupados();
          // the shorter form only counts when it is really shorter
          const t = { normal: tallas.normal, corta: tallas.corta.h < tallas.normal.h ? tallas.corta : undefined };
          const clave = JSON.stringify([Math.round(p.x), Math.round(p.y), t, ventana, ocupado]);
          if (clave !== recuerdo) {
            recuerdo = clave;
            const s = colocar(p, t, ventana, ocupado);
            caja.style.setProperty("--dlg-x", `${s.x}px`); caja.style.setProperty("--dlg-y", `${s.y}px`);
            caja.classList.toggle("corta", s.corta);
          }
          caja.classList.add("anclado");
        } else caja.classList.remove("anclado", "corta");
        requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    },
  };
}
