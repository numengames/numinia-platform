// sitios-vr: the three layers of the headset panels' spots (C7 of the floating screens).
//   1. the engine's  each panel's own birth place (in front of you): `sitio()` says `undefined` and the panel keeps its own placement
//   2. the world's   `capaMundo().vr` (apps/plaza/capa-mundo.ts), fixed by the world's owner for everyone in that world
//   3. the player's  this device's `numinia.vr.sitios` in localStorage: the spot a hand left a panel at, kept until «Volver a su sitio»
//                    (a double trigger on the panel's handle) or «Recolocar paneles» (the VR menu's Ajustes)
// `componer` (packages/feature/src/sitios.ts) picks the top layer that says something. A spot is a `SitioVR`, measured from the body (the rig):
// packages/render/src/sitios-vr.ts turns it into a place and back; render only receives the spot and says when a hand let go.
// Nothing here throws: a storage that is full, blocked or holds rubbish is the same as a player who never moved anything.
import { ID_SITIO, MAX_SITIOS, componer, leerInterfazTolerante } from "../../packages/feature/src/sitios.ts";
import type { SitioVR } from "../../packages/feature/src/sitios.ts";

export const CLAVE_SITIOS_VR = "numinia.vr.sitios";
type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type OrigenSitioVR = "jugador" | "mundo" | "motor";

const almacenDelAparato = (): Almacen | null => { try { return (globalThis as { localStorage?: Almacen }).localStorage ?? null; } catch { return null; } };

export function crearSitiosVR(o: { mundo: () => Record<string, SitioVR>; almacen?: Almacen | null }) {
  const almacen = o.almacen === undefined ? almacenDelAparato() : o.almacen;
  let capa: Record<string, SitioVR> = {};
  // read once; a page changes its own storage only through this object (a second tab saving later wins when this page next loads)
  try { const raw = almacen?.getItem(CLAVE_SITIOS_VR); if (raw) capa = leerInterfazTolerante({ vr: JSON.parse(raw) }).vr; } catch { capa = {}; }
  const guardarTodo = (): void => {
    try { if (Object.keys(capa).length) almacen?.setItem(CLAVE_SITIOS_VR, JSON.stringify(capa)); else almacen?.removeItem(CLAVE_SITIOS_VR); } catch { /* full or blocked: it lasts this page only */ }
  };
  const delMundo = (id: string): SitioVR | undefined => { try { return o.mundo()[id]; } catch { return undefined; } };
  return {
    /** The player's layer (a copy). */
    jugador: (): Record<string, SitioVR> => ({ ...capa }),
    /** The spot in effect for a panel: the player's, else the world's, else `undefined` (the panel's own birth place). */
    sitio: (id: string): SitioVR | undefined => componer<SitioVR | undefined>(undefined, delMundo(id), capa[id]),
    /** Which layer says where a panel is today. */
    origen: (id: string): OrigenSitioVR => (capa[id] ? "jugador" : delMundo(id) ? "mundo" : "motor"),
    /** A hand left panel `id` at `s`: it is the player's from now on. Returns false (and keeps nothing) for an id or a spot that does not read. */
    guardar(id: string, s: SitioVR): boolean {
      if (!ID_SITIO.test(id)) return false;
      const r = leerInterfazTolerante({ vr: { [id]: s } }).vr[id];
      if (!r || (!capa[id] && Object.keys(capa).length >= MAX_SITIOS)) return false;
      capa = { ...capa, [id]: r }; guardarTodo(); return true;
    },
    /** «Volver a su sitio»: forget the player's spot of one panel (the world's, or the engine's, comes back). */
    quitar(id: string): boolean { if (!capa[id]) return false; const { [id]: _fuera, ...resto } = capa; capa = resto; guardarTodo(); return true; },
    /** «Recolocar paneles»: forget every spot of the player. Returns how many there were. */
    quitarTodos(): number { const n = Object.keys(capa).length; capa = {}; guardarTodo(); return n; },
  };
}
