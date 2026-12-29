/** The library in the browser: the rest of the list. */
import { addItems, type LateItem } from '../piezas/lista-cliente';

const BATCH = 48;

/** What did not come drawn is added a batch at a time, so the page never stops to draw it all. */
function addTheRest(): void {
  const source = document.querySelector<HTMLElement>('[data-library-rest]');
  if (!source) return;
  const rest = JSON.parse(source.textContent ?? '[]') as LateItem[];
  const next = (from: number): void => {
    addItems('lab-library', rest.slice(from, from + BATCH));
    if (from + BATCH < rest.length) window.setTimeout(next, 40, from + BATCH);
  };
  // After the list's own engine has started.
  window.setTimeout(next, 0, 0);
}

export function mountLibrary(): void {
  addTheRest();
}
