// musica — the pure rules a page and a test share: where in the track the world is, and who hears which speaker. Kept apart from
// client.ts so the first-load bundle carries none of it (only the page's lazy player, apps/plaza/musica.ts, imports this).
/** The server's tick rate; a test checks it is the same as feature.ts's (no import: that would split the declaration into its own first-load chunk). */
export const TICK_HZ = 20;

export type Estado = { sonando: boolean; desde: number; quieto: number };
export type Donde = { ambiente: boolean; x: number; z: number; radio: number };

/** How far into the track (seconds, not yet wrapped at its length) the world is, from the server's clock in ms (`relojServidorMs`; null = the page has no clock yet). Pure. */
export function posicionS(a: Estado, relojMs: number | null): number {
  if (!a.sonando) return a.quieto / 1000;
  if (relojMs === null || !Number.isFinite(relojMs)) return 0;
  return Math.max(0, (relojMs - (a.desde * 1000) / TICK_HZ) / 1000);
}
/** Where the player's element must be for a track `dur` seconds long: a loop wraps; otherwise `fin` once the track is over. Pure. */
export function enPista(pos: number, dur: number, bucle: boolean): { t: number; fin: boolean } {
  if (!(dur > 0) || !Number.isFinite(dur)) return { t: Math.max(0, pos), fin: false };
  if (bucle) return { t: ((pos % dur) + dur) % dur, fin: false };
  return pos >= dur ? { t: dur, fin: true } : { t: Math.max(0, pos), fin: false };
}
/** Does this person hear the speaker from where they stand? An ambient speaker plays everywhere; a positional one within its radius (+ `margenM`, so the edge does not flicker). Pure. */
export function seOye(a: Donde, yo: { x: number; z: number } | null, margenM = 0): boolean {
  if (a.ambiente) return true;
  return !!yo && Math.hypot(a.x - yo.x, a.z - yo.z) <= a.radio + margenM;
}
/** A page this far off the world's clock (s) jumps back onto it; the same threshold the world's other sounds use (packages/render/src/medios.ts SINCRO_S). */
export const SALTO_S = 0.6;
