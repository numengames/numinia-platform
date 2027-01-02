// pesca: what sounds in each phase (VR and flat screen, at the server's moment). The function is PURE —from the previous phase and
// the new one comes the sound id, or nothing— and it sounds through the page's single door (`sonar.ts` → `sonarLocal`: catalogue row,
// file if there is one and `sintesis.ts` recipe if not, bus «efectos»), not through a Web Audio of its own. It is my rod:
// local. The caught fish is heard by those around and the server sends it.
//  · mordisqueo: `pesca-mordisqueo`, a soft, high tick (something brushes the bait)
//  · picada:     `pesca-picada`, the lower double knock that is not mistaken for the tick or for the reel-in
//  · enganche:   `pesca-enganche`, one low clack that rises: the strike took (picada → pelea). Without it the hook was only
//                a text change, and a nibble that goes by with no vibration left no sound to tell «hooked» from «still biting»
// sonidos.ts already hears the cast and the splash; mordisqueo, picada and enganche sound only here.
import { sonar } from "./sonar.ts";

export type Fase = "nada" | "espera" | "mordisqueo" | "picada" | "pelea";
export type SonidoFase = "mordisqueo" | "picada" | "enganche";

/** Which fishing sound a phase change makes (nibble, bite, hook; success/failure come from the result, in pesca.ts). The hook only
 *  sounds after a bite: a fight that starts from anywhere else is not a strike. */
export function sonidoDeFase(antes: Fase, ahora: Fase): SonidoFase | null {
  if (antes === ahora) return null;
  if (ahora === "pelea") return antes === "picada" ? "enganche" : null;
  return ahora === "mordisqueo" ? "mordisqueo" : ahora === "picada" ? "picada" : null;
}

/** catalogue id of each phase sound */
export const ID: Record<SonidoFase, string> = { mordisqueo: "pesca-mordisqueo", picada: "pesca-picada", enganche: "pesca-enganche" };
const GAIN = { mordisqueo: 0.5, picada: 0.8, enganche: 0.7 } as const;

/** Plays what applies when going from `antes` to `ahora`; returns what sounded (the test and the e2e read it). */
export function sonarFase(antes: Fase, ahora: Fase, sonarId: typeof sonar = sonar): SonidoFase | null {
  const s = sonidoDeFase(antes, ahora);
  if (s) sonarId(ID[s], { gain: GAIN[s] }, 120);
  return s;
}
