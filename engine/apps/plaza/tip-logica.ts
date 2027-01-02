// tip-logica: the engine's ONE tooltip, pure part (no DOM). It follows the pattern of the web platform's single tooltip
// (a thought bubble, same words as the control's name, shown at once, on mouse AND keyboard focus, Esc closes) and shares no
// code with it. The DOM part is tip.ts; the look is tip.css.
//
// Pattern, as measured in the platform's own tests and stylesheet (read, not copied):
//  · the bubble hangs from the TOP RIGHT vertex of the control: its lower left corner sits 1 CSS cm away along the up-right
//    diagonal (1 cm in total, DIAGONAL on each axis); anchored to the control, never to the pointer, so mouse and keyboard
//    agree and it stays still while the pointer moves inside the control;
//  · it only leaves that spot when the window would cut it, and then as little as possible; with no room above it goes under
//    the control when it had to slide over it; it never covers the control;
//  · no delay and no entrance animation (RETARDO_MS = 0), never on touch (a tap presses the button).

/** 1 CSS cm in px (96 dpi / 2.54). */
export const CM = 96 / 2.54;
/** The offset on each axis for 1 cm in total along the diagonal. */
export const DIAGONAL = CM / Math.SQRT2;
/** Milliseconds between pointing at a control and the bubble: the platform shows it at once. */
export const RETARDO_MS = 0;
/** Gap kept between the bubble and the window's edge. */
export const MARGEN = 8;

export interface Caja { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }
export interface Medida { readonly width: number; readonly height: number }
export interface Sitio { readonly left: number; readonly top: number; readonly below: boolean }

const entre = (v: number, bajo: number, alto: number): number => Math.max(bajo, Math.min(v, alto));

/** Where the bubble goes for a control's box. A pure function of the box: the same box, the same place. */
export function colocarTip(control: Caja, tip: Medida, ventana: Medida, margen = MARGEN): Sitio {
  const querido = control.right + DIAGONAL;
  const left = entre(querido, margen, Math.max(margen, ventana.width - tip.width - margen));
  const corrido = left < querido - 0.5; // the window pushed it back over the control
  const arriba = control.top - DIAGONAL - tip.height;
  const tope = Math.max(margen, ventana.height - tip.height - margen);
  if (arriba >= margen) return { left, top: Math.min(arriba, tope), below: false };
  if (!corrido) return { left, top: entre(arriba, margen, tope), below: false };
  return { left, top: entre(control.bottom + DIAGONAL, margen, tope), below: true };
}

/** What the bubble says: the control's `data-tip`, trimmed. Empty means no bubble (the control keeps only its accessible name). */
export function textoDelTip(el: { getAttribute(k: string): string | null }): string {
  return (el.getAttribute("data-tip") ?? "").trim();
}

/** Whether the bubble should also be described to assistive tech: not when it only repeats the control's accessible name. */
export function hayQueDescribir(texto: string, nombre: string | null): boolean {
  return !!texto && (nombre ?? "").trim() !== texto;
}
