// liberacion: model files nobody places any more give their graphics memory back, and a thing lets go of the copy it shows.
import type * as THREE from "three/webgpu";
import { crearRetencion, liberarCopia, liberarModelo } from "../modelos-cache.ts";
import type { Gltf, Slot } from "./ranura.ts";
import type { Tools } from "./herramientas-modelos.ts";
import type { Horneado } from "./horneado.ts";

export type ContextoLiberacion = {
  things: ReadonlyMap<string, Slot>;
  files: Map<string, unknown>;
  cargados: Map<string, { g: Gltf; quietoDe: Tools["quietoDe"] }>;
  horneado: Horneado;
  instanciasPreparadas: Set<string>;
  quitarTela: (m: THREE.Mesh) => void;
  /** The geometries just disposed: whoever drew them instanced drops them too. */
  alLiberar: (geos: Set<THREE.BufferGeometry>) => void;
};

export function crearLiberacion(o: ContextoLiberacion) {
  // Models nobody places any more give their graphics memory back (modelos-cache.ts).
  const retencion = crearRetencion({
    claves: () => o.files.keys(),
    enUso: () => new Set([...o.things.values()].flatMap((s) => (s.usa ? [s.usa] : []))),
    soltar: (clave) => {
      const c = o.cargados.get(clave), horneados = o.horneado.restos(clave);
      const geos = liberarModelo([c?.g.scene, horneados.escena, c?.quietoDe.olvidar(clave)?.escena], horneados.piezas);
      for (const m of [o.files, o.cargados] as Map<string, unknown>[]) m.delete(clave);
      o.horneado.olvidar(clave);
      o.instanciasPreparadas.delete(clave);
      o.alLiberar(geos);
    },
  });
  /** A thing stops showing its copy (removed, or about to load another model). */
  function soltarCopia(s: Slot): void {
    if (!s.medio) liberarCopia(s.group, (m) => o.quitarTela(m));
    s.usa = undefined;
  }
  return { retencion, soltarCopia };
}
