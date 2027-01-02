// misiones — reading around an adventure without crediting anything. The server alone advances progress: these are the
// pure decisions of a page that lets you read an earlier step again, look ahead, and come back. No DOM, no wire.

/** The step being read after moving `by` from `seen` (null = the step to do now). Returns null when that is `now` again. */
export function readStep(total: number, now: number, seen: number | null, by: number): number | null {
  const next = Math.max(0, Math.min(total - 1, (seen ?? now) + by));
  return total <= 0 || next === now ? null : next;
}

/** What a page says about the step being read. */
export function readingText(n: number, total: number, text: string, done: boolean, language: string): string {
  const en = language.startsWith("en");
  const state = done ? (en ? "Done." : "Hecho.") : (en ? "Not done: reading it does not count it." : "Sin hacer: leerlo no lo da por hecho.");
  return en ? `Reading step ${n + 1} of ${total}: ${text} ${state}` : `Leyendo el paso ${n + 1} de ${total}: ${text} ${state}`;
}
