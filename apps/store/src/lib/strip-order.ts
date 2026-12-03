/**
 * The strip's own order (2026-12-03): each person sorts the squares of their
 * communities by dragging them (or Alt+↑/↓ on a focused square), and the
 * strip keeps that order on this browser. A community the order does not
 * name yet (one joined later) keeps its default place after the sorted ones.
 */

/** Where the order is kept on this browser. */
export const STRIP_ORDER_KEY = 'numinia:strip-order';

/** The saved order: the keys of the squares, first to last; nothing when the value is not a list of keys. */
export function readStripOrder(raw: string | null): readonly string[] {
  if (raw === null) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  return Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : [];
}

/** The items in the saved order; the ones it does not name follow, in their default order. */
export function inStripOrder<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  saved: readonly string[],
): T[] {
  const place = new Map(saved.map((key, index) => [key, index]));
  const rank = (item: T): number => place.get(keyOf(item)) ?? -1;
  const named = items.filter((item) => rank(item) >= 0).sort((a, b) => rank(a) - rank(b));
  const rest = items.filter((item) => rank(item) < 0);
  return [...named, ...rest];
}

/** The keys with one of them moved by `step` places (−1 up, +1 down), never past either end. */
export function stepInStrip(keys: readonly string[], key: string, step: number): string[] {
  const from = keys.indexOf(key);
  const next = [...keys];
  if (from === -1) return next;
  const to = Math.max(0, Math.min(keys.length - 1, from + step));
  next.splice(from, 1);
  next.splice(to, 0, key);
  return next;
}
