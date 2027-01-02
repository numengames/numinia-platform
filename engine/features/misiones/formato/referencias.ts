// The `cual` of a `hace` step against what the world really has: a button, thing or hoop nobody can ever find leaves the step impossible.
// Pure. The caller reads the world's files and says what exists; what it cannot know it leaves out, and that is not checked.
import type { Issue } from "../../../packages/core/src/index.ts";
import type { AccionHace, Mision } from "./mision.ts";

/** `ids`: what the world's files put there. `dinamico`: ids that may appear while people play (never reported). */
export type Destino = { ids: ReadonlySet<string>; dinamico?: (id: string) => boolean };
export type Destinos = { botones?: Destino; cosas?: Destino; canastas?: Destino };

const BOTON = { donde: "botones", que: "ningún botón", fichero: "entorno/interacciones.json (botones)" } as const;
const COSA = { donde: "cosas", que: "ninguna cosa que se coja", fichero: "entorno/interacciones.json (cosas)" } as const;
const CANASTA = { donde: "canastas", que: "ninguna canasta", fichero: "entorno/canasta.json" } as const;
const DE: Partial<Record<AccionHace, typeof BOTON | typeof COSA | typeof CANASTA>> = { pulsa_boton: BOTON, coge_objeto: COSA, lanza_objeto: COSA, tira_canasta: CANASTA, encesta: CANASTA };

export function revisarCual(misiones: ReadonlyMap<string, Mision>, destinos: Destinos): Issue[] {
  const out: Issue[] = [];
  for (const m of misiones.values()) m.pasos.forEach((p, i) => {
    if (p.tipo !== "hace" || !p.cual) return;
    const d = DE[p.accion], x = d && destinos[d.donde];
    if (!d || !x || x.ids.has(p.cual) || x.dinamico?.(p.cual)) return;
    out.push({ path: `misiones/${m.id}: pasos[${i}].cual`, message: `el mundo no tiene ${d.que} «${p.cual}» (hay: ${[...x.ids].join(", ") || "ninguno"}; van en ${d.fichero}): el paso no se podrá completar` });
  });
  return out;
}
