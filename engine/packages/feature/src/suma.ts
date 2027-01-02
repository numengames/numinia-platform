// A running total that never passes the `max` its message field declares: past it the event would not validate and be lost.
export function sumaConTope(campo: object, total: number, mas = 0): number {
  const max = (campo as { max?: number }).max;
  return Math.min(total + mas, max ?? Infinity);
}
