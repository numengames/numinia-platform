// teclas-extras: which of an action's fixed extra keys are worth showing next to its main key (F1, Settings → Controls).
// The numeric-pad twins and the right-hand Shift still work; they are only left out of what the person reads.

export const extrasVisibles = (a: { extra?: readonly string[] }): string[] =>
  (a.extra ?? []).filter((x) => !/^Numpad|^Shift/.test(x));
