// What can be looked at from here: named cards with a place, close by. It only reads what the server already shared: nothing is
// used and no destination is made up. The key, the prompt button, the phone menu and the VR trigger all ask through this list.
import { alAlcanceEnAltura } from "../../packages/feature/src/declaracion.ts";
import { tx, idiomaActivo } from "../../packages/feature/src/idioma.ts";

/** Metres on the floor plane within which a thing can be looked at without pointing at it. */
export const OBSERVAR_M = 3;

type Carta = { feature: string; key: string; name: string; at?: { x: number; z: number } };
type Features = { cards?(): readonly Carta[]; stateOf?(feature: string): ReadonlyMap<string, { decorado?: unknown; y?: unknown }>; stateVersion?: number };
export type Observable = { feature: string; key: string; intent: string; prompt: string; name: string; distance: number; at?: { x: number; z: number } };

export function crearObservables(features: Features) {
  let cartas: readonly Carta[] = [], firma = "";
  return (p: { x: number; y: number; z: number }): Observable[] => {
    // cards() fills every card of the world: read again only when the shared state or the language changed
    const ahora = `${features.stateVersion ?? NaN}|${idiomaActivo()}`;
    if (features.stateVersion === undefined || ahora !== firma) { firma = ahora; cartas = features.cards?.() ?? []; }
    const out: Observable[] = [];
    for (const c of cartas) {
      if (!c.at) continue;
      const distance = Math.hypot(c.at.x - p.x, c.at.z - p.z);
      if (!(distance <= OBSERVAR_M)) continue;
      const v = features.stateOf?.(c.feature)?.get(c.key);
      if (v?.decorado === true || !alAlcanceEnAltura(p.y, v?.y)) continue;
      out.push({ feature: c.feature, key: c.key, intent: "", prompt: tx(`look at ${c.name}`, `observar ${c.name}`), name: c.name, distance, at: c.at });
    }
    return out.sort((a, b) => a.distance - b.distance);
  };
}
