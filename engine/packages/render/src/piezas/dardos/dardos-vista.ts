// dardos-vista: the always-present face of the dartboards in the world. The real code (dardos.ts: the boards, the darts, the
// AR wall game) is fetched with the first board the server lists, so a world without darts never downloads it and the first
// load stays light. Until it arrives the handles answer «nothing yet» (null / zero); the last lists are drawn on arrival.
import type * as THREE from "three/webgpu";
import type { Sitio3D, Dardo3D } from "./dardos.ts";

type Real = ReturnType<typeof import("./dardos.ts")["crearDianas3D"]>;

export function vistaDardos(h: { world: THREE.Object3D }) {
  let real: Real | null = null, carga: Promise<Real | null> | null = null;
  let sitiosUlt: Sitio3D[] = [], clavadosUlt: Dardo3D[] = [];
  const ganchos = new Set<(dt: number) => void>(); // per-frame hooks live here, so they work before the boards arrive
  const cargar = (): Promise<Real | null> => (carga ??= import("./dardos.ts").then((m) => {
    real = m.crearDianas3D({ world: h.world });
    real.sitios(sitiosUlt); real.clavados(clavadosUlt);
    return real;
  }).catch((e) => { carga = null; console.warn(`[dardos] no se pudo cargar las dianas: ${(e as Error)?.message ?? e}`); return null; })); // i18n-ok: developer log
  return {
    /** Fetch the boards' code now (the page's AR game and the VR throws wait on it); resolves null if it failed. */
    cargar,
    /** AR-D4 handles (dardos-duelo-plaza-3d.ts): a board's group and face, one stuck dart's mesh, and a per-frame hook. */
    grupo: (id: string) => real?.grupo(id) ?? null,
    malla: (id: string, quien: number, numero: number): THREE.Object3D | null => real?.malla(id, quien, numero) ?? null,
    alFotograma(fn: (dt: number) => void): () => void { ganchos.add(fn); return () => ganchos.delete(fn); },
    actualizar(dt: number): void { for (const fn of ganchos) fn(dt); },
    sitios(lista: Sitio3D[]): void { sitiosUlt = lista; if (real) real.sitios(lista); else if (lista.length) void cargar(); },
    clavados(lista: Dardo3D[]): void { clavadosUlt = lista; real?.clavados(lista); },
    /** Where a board's throwing line is and which way to face it (radians, the avatar's rumbo), or null. */
    linea: (id: string) => real?.linea(id) ?? null,
    /** VR: where a hand's ray meets this board's face (board radii), or null (see dardos.ts). */
    apuntar: (id: string, origen: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }) => real?.apuntar(id, origen, dir) ?? null,
    /** VR throws (dardos-vr.ts): a board's group, its scaled face and its site. */
    una: (id: string) => real?.una(id),
    contar: () => real?.contar() ?? { dianas: 0, dardos: 0 },
  };
}
