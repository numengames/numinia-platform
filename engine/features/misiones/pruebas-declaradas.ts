// The tests an adventure selects, read from the world's own declarations (same source as packages/server/src/qa-lista.ts):
// the `qa.prueba` of the dialogue options that advance it. Nothing declared = nothing selected.
import type { Aventura } from "./formato.ts";

/** One sweep of every dialogue per loaded adventure. A load, or what an AI writes, makes a new object, so two versions never
 *  share an entry, and the old one is collected with it. */
const leidas = new WeakMap<object, Map<string, Set<string>>>();

export function pruebasDeclaradas(A: Pick<Aventura, "pnjs" | "cosas">, mision: string): string[] {
  let todas = leidas.get(A);
  if (!todas) {
    leidas.set(A, (todas = new Map()));
    for (const quien of [...A.pnjs.values(), ...A.cosas.values()]) {
      for (const nodo of Object.values(quien.dialogo?.nodos ?? {})) {
        for (const o of nodo.opciones) {
          if (!o.qa || o.accion?.tipo !== "avanzar_paso") continue;
          let suyas = todas.get(o.accion.mision);
          if (!suyas) todas.set(o.accion.mision, (suyas = new Set()));
          suyas.add(o.qa.prueba);
        }
      }
    }
  }
  return [...(todas.get(mision) ?? [])];
}
