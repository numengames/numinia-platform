/** How far the page scrolls back so a stuck head stops covering a focused item. */
export function liftBy(itemTop: number, headBottom: number): number {
  return itemTop < headBottom ? itemTop - headBottom - 8 : 0;
}

/** How far a strip scrolls to show a focused item clear of its faded edge. */
export function revealBy(
  item: { left: number; right: number },
  strip: { left: number; right: number },
  clear: number,
): number {
  if (item.left >= strip.left && item.right <= strip.right) return 0;
  return item.left < strip.left ? item.left - strip.left - clear : item.right - strip.right + clear;
}

/**
 * Where Tab goes inside a layer that holds the keyboard: round from the last
 * to the first and back. Undefined leaves the move to the browser.
 */
export function wrapTarget<T>(
  items: readonly T[],
  current: T | null,
  backwards: boolean,
): T | undefined {
  const at = current === null ? -1 : items.indexOf(current);
  if (at === -1) return backwards ? items.at(-1) : items[0];
  if (backwards) return at === 0 ? items.at(-1) : undefined;
  return at === items.length - 1 ? items[0] : undefined;
}
