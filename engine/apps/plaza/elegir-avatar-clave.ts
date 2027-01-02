// ELE1: «Choose your avatar before entering» — the small pure part. Whether the chooser shows, and the one thing the page
// remembers (per world, on this device): that this person has chosen. No DOM and no engine here: test/elegir-avatar.test.ts reads it.
// The choice itself is the server's (`avatar.elegir`, saved with the identity); this key only says «do not ask again».

export const PREFIJO = "numinia.avatar-entrada.";
/** The part of `localStorage` used (a test passes a plain object). */
export type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The storage key of a world: its name (or the host when it has none). */
export const claveDe = (mundo: string): string => `${PREFIJO}${String(mundo || "mundo").slice(0, 80)}`;

export function recordado(a: Almacen | null, mundo: string): boolean {
  try { return !!a && a.getItem(claveDe(mundo)) !== null; } catch { return false; } // a blocked store: ask every time
}
export function recordar(a: Almacen | null, mundo: string, tarjeta: string): void {
  try { a?.setItem(claveDe(mundo), tarjeta); } catch { /* blocked store: it asks again next time */ }
}
export function olvidar(a: Almacen | null, mundo: string): void {
  try { a?.removeItem(claveDe(mundo)); } catch { /* nothing to forget */ }
}

/** Show the chooser? The world's switch is on, this device has no choice for this world yet, and there is something to choose from
 * (two cards or more). An AI is never offered one (the world fixes its body), and nobody is asked inside a headset. Pure. */
export function debeElegir(o: { activa: boolean; recordado: boolean; tarjetas: number; esIA?: boolean; enVR?: boolean }): boolean {
  return o.activa && !o.recordado && o.tarjetas >= 2 && !o.esIA && !o.enVR;
}
