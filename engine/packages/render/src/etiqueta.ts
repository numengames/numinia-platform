// A text over an avatar: which one stays when two arrive (GES1). A wave's «¡Hola!» and the «speaking» tag go over the same head:
// the tag fires on every voice frame, so it must never take the place of a label that is still up (live QA, 2026-12-09: a person
// waved and talked, the people near saw «habla» and never the wave). A `suave` label (the tag) gives way; anything else replaces.

/** What is over the avatar now: when it expires (ms, same clock as `ahora`) and whether it was soft. */
export type EtiquetaViva = { until: number; suave: boolean };

/** Does a new label with this softness take the place of the one that is up (`vivo`, or none)? */
export function reemplaza(vivo: EtiquetaViva | undefined, suave: boolean, ahora: number): boolean {
  return !(suave && vivo !== undefined && !vivo.suave && ahora < vivo.until);
}
