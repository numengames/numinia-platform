// Where a window with no kept spot opens (pure; a lazy chunk, loaded the first time a window opens: the first window is alone and goes to the middle).
import type { Caja } from "./ventanas.ts";

/** The step a window with no kept spot is moved down and right, per try, to leave the open windows' title bars in sight (px). */
export const PASO_CASCADA = 28;
/** Height of a window's title bar (px): the strip that must stay in sight. */
export const ALTO_CABEZA = 56;
const MARGEN = 12;

/** A sheet covers the whole screen; a desktop window leaves the HUD strips clear. */
export function huecoCompleto(vista: { w: number; h: number }, arriba: number, franja: number, hoja: boolean): Caja {
  if (hoja) return { x: 0, y: 0, ...vista };
  const y = arriba + MARGEN;
  return { x: MARGEN, y, w: Math.max(0, vista.w - 2 * MARGEN), h: Math.max(0, vista.h - y - franja - MARGEN) };
}

const solape = (a: Caja, b: Caja): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Where a window with no kept spot opens. With nothing else open it is the middle (`centro`, as the CSS centres it); with other windows open it is
 * the middle, a few steps down and right, or a side/corner of the screen, whichever covers the least of them, counting their title bars three times
 * as much (the bar is what you grab). Ties go to the closest to the middle. `franja` = the action bar's strip, which a window never starts below. */
export function elegirHueco(caja: { w: number; h: number }, centro: { x: number; y: number }, vista: { w: number; h: number }, franja: number, ocupadas: readonly Caja[]): { x: number; y: number } {
  if (!ocupadas.length) return centro;
  const izq = MARGEN, der = Math.max(izq, vista.w - caja.w - MARGEN), arriba = MARGEN, abajo = Math.max(arriba, vista.h - franja - caja.h - MARGEN);
  const pruebas: Array<{ x: number; y: number }> = [];
  for (let k = 0; k <= 5; k++) pruebas.push({ x: centro.x + k * PASO_CASCADA, y: centro.y + k * PASO_CASCADA });
  for (const x of [izq, der, centro.x]) for (const y of [arriba, abajo, centro.y]) pruebas.push({ x, y });
  for (const o of ocupadas) { // beside an open window, or one stair below its title bar (its bar stays in sight)
    pruebas.push({ x: o.x + o.w + 12, y: o.y }, { x: o.x - caja.w - 12, y: o.y }, { x: o.x + PASO_CASCADA, y: o.y + ALTO_CABEZA + 4 }, { x: o.x - PASO_CASCADA, y: o.y + ALTO_CABEZA + 4 });
  }
  for (const p of pruebas) { p.x = Math.min(Math.max(p.x, izq), der); p.y = Math.min(Math.max(p.y, arriba), abajo); } // inside the screen, above the bar's strip
  let mejor = pruebas[0], puntos = Infinity;
  for (const p of pruebas) {
    const c = { x: p.x, y: p.y, w: caja.w, h: caja.h };
    let costo = 0;
    for (const o of ocupadas) costo += solape(c, o) + 3 * solape(c, { ...o, h: Math.min(ALTO_CABEZA, o.h) });
    costo += Math.hypot(p.x - centro.x, p.y - centro.y); // a tie goes to the closest to the middle
    if (costo < puntos) { puntos = costo; mejor = p; }
  }
  return mejor;
}

type Punto = { x: number; y: number };
/** Puts an opened window in its place (what `recolocar` of arrastrar.ts does when no spot is kept and other windows are open); a lazy chunk, so none of it weighs on the first load. */
export function colocarVentana(o: {
  caja: HTMLElement; centro: Punto; tamano(): { w: number; h: number }; vista(): { w: number; h: number }; franja(): number; ocupadas(): Caja[];
  poner(x: number, y: number): void; visible(): boolean; guardar(h: Punto | null): void; actual(): Punto | null;
}): void {
  const h = elegirHueco(o.tamano(), o.centro, o.vista(), o.franja(), o.ocupadas());
  o.guardar(h); o.poner(h.x, h.y);
  // the window may still have been growing when it was measured (a page filled after it opened): one look at its real size, and it is lifted clear of the bar's strip
  requestAnimationFrame(() => {
    const q = o.caja.getBoundingClientRect(), tope = o.vista().h - o.franja();
    if (!o.visible() || !o.actual() || q.bottom <= tope) return;
    const n = { x: q.left, y: Math.max(12, tope - q.height - 12) };
    o.guardar(n); o.poner(n.x, n.y);
  });
}
