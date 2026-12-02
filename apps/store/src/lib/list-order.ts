/**
 * The order of a list by one of its columns (2026-12-02): every list of the
 * site that can be drawn as rows is put in order from its head, the same
 * way. A row that does not say goes last either way; a tie keeps the order
 * the rows came in.
 */
export type OrderValue = string | number | null;

/** What a row's attribute says for a column: nothing, a number or its words. */
export function orderValue(raw: string | null | undefined, numeric = false): OrderValue {
  const text = (raw ?? '').trim();
  if (text === '') return null;
  if (!numeric) return text;
  const value = Number(text);
  return Number.isNaN(value) ? null : value;
}

export function inOrder<T>(
  items: readonly T[],
  valueOf: (item: T) => OrderValue,
  down = false,
): readonly T[] {
  const turn = down ? -1 : 1;
  return items
    .map((item, at) => ({ item, at, value: valueOf(item) }))
    .sort((a, b) => {
      const [x, y] = [a.value, b.value];
      if (x === null || y === null) {
        if (x !== y) return x === null ? 1 : -1;
      } else if (x !== y) {
        const step =
          typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y), undefined, { sensitivity: 'base', numeric: true });
        if (step !== 0) return turn * step;
      }
      return a.at - b.at;
    })
    .map((entry) => entry.item);
}
