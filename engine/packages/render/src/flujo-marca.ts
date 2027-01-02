// flujo-marca: the only part of the flowing materials (flujo.ts) in the first load: is anything in this model marked, and if so fetch the rest.
import type * as THREE from "three/webgpu";
import type { Nivel } from "./calidad.ts";

/** Each view supplies live callbacks. Standalone loaders can use the default. */
export type EntornoFlujo = { nivel: () => Nivel; reducido: () => boolean };
export const entornoFlujo: EntornoFlujo = { nivel: () => "A", reducido: () => false };

/** Dress the materials marked with a `flujo` custom property (glTF material extras). Unmarked models fetch nothing; a failed fetch keeps the model as it is. */
export async function vestirSiMarcado(raiz: THREE.Object3D, env: EntornoFlujo = entornoFlujo): Promise<void> {
  let marcado = false;
  raiz.traverse((o) => { const m = (o as THREE.Mesh).material; if (m && [m].flat().some((x) => x.userData.flujo !== undefined)) marcado = true; });
  if (marcado) await import("./flujo.ts").then((f) => f.vestirFlujo(raiz, env)).catch((e) => console.warn(`[flujo] ${(e as Error)?.message ?? e}`));
}
