/**
 * A filter or a sort changes the list at once; the rows that stayed then slide from where they
 * were (transition family «filtrar»). Only the drawing lags, by a transform: nothing waits.
 * The times come from the `--tx-*` tokens of styles/tx-controles.css.
 */

export interface Fila {
  getBoundingClientRect(): { readonly top: number; readonly left: number; readonly height: number };
  animate?(frames: Record<string, string | number>[], timing: KeyframeAnimationOptions): unknown;
  getAnimations?(): readonly { readonly id: string; cancel(): void }[];
}

export interface Ritmo {
  /** The slide. */
  readonly ms: number;
  /** The short fade that replaces it under reduced motion. */
  readonly quiet: number;
  /** Reduced motion. */
  readonly still: boolean;
  /** The height of the viewport: what is outside it does not move. */
  readonly screen: number;
}

const SLIDE = 'tx-recoloca';

/** A time token as CSS gives it back: `200ms`, or `.2s` once minified. */
export function milisegundos(css: string, fallback: number): number {
  const value = css.trim();
  const number = Number.parseFloat(value);
  if (!(number >= 0)) return fallback;
  return Math.round(value.endsWith('ms') ? number : number * 1000);
}

export function recolocar(rows: readonly Fila[], change: () => void, rhythm: Ritmo): void {
  const before = rows.map((row) => row.getBoundingClientRect());
  change();
  for (const row of rows)
    for (const running of row.getAnimations?.() ?? []) if (running.id === SLIDE) running.cancel();
  const onScreen = (box: { top: number; height: number }): boolean =>
    box.top < rhythm.screen && box.top + box.height > 0;
  rows.forEach((row, index) => {
    const from = before[index]!;
    const to = row.getBoundingClientRect();
    if (!from.height || !to.height || !(onScreen(from) || onScreen(to))) return;
    const x = from.left - to.left;
    const y = from.top - to.top;
    if (!x && !y) return;
    if (rhythm.still) {
      row.animate?.([{ opacity: 0 }, { opacity: 1 }], { id: SLIDE, duration: rhythm.quiet });
      return;
    }
    row.animate?.([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], {
      id: SLIDE,
      duration: rhythm.ms,
      easing: 'cubic-bezier(.2,0,0,1)',
    });
  });
}
