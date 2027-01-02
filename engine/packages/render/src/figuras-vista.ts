// figuras-vista: the always-present face of the standing figures (a house avatar drawn as a still person: the training dummies). The real
// code (figuras.ts: the VRM clones, the pose, the lean of a blow) is fetched with the first figure asked for, so a world with none never
// downloads it and the first load stays light. Until it arrives (or if it fails) `poner` answers false and the feature draws its stand-in.
import type * as THREE from "three/webgpu";
import type { FiguraPed } from "./figuras.ts";

export type { FiguraPed };
type Real = ReturnType<typeof import("./figuras.ts")["crearFiguras"]>;

export function vistaFiguras(h: { world: THREE.Object3D; compilar?: (o: THREE.Object3D) => Promise<unknown> }) {
  let real: Real | null = null, carga: Promise<Real | null> | null = null, fallo = false;
  const ultimas = new Map<string, { ped: FiguraPed; listo?: () => void }>(); // asked for before the code arrived: replayed on arrival
  const cargar = (): Promise<Real | null> => (carga ??= import("./figuras.ts").then((m) => {
    real = m.crearFiguras(h);
    for (const [k, x] of ultimas) real.poner(k, x.ped, x.listo);
    return real;
  }).catch((e) => { fallo = true; console.warn(`[figuras] no se pudo cargar el código: ${(e as Error)?.message ?? e}`); for (const x of ultimas.values()) x.listo?.(); return null; })); // i18n-ok: developer log
  return {
    /** Ask for a figure at `key` (or move it); `null` takes it away. True = it is drawn now; otherwise `listo` is called once when it arrives or fails. */
    poner(key: string, ped: FiguraPed | null, listo?: () => void): boolean {
      if (!ped) { ultimas.delete(key); return real?.poner(key, null) ?? false; }
      if (fallo) return false;
      ultimas.set(key, { ped, listo });
      if (real) return real.poner(key, ped, listo);
      void cargar();
      return false;
    },
    /** A blow on the figure at `key`: it leans back for a moment. */
    golpe: (key: string): void => real?.golpe(key),
    /** Once a frame: free while nothing leans. */
    actualizar: (dt: number): void => real?.actualizar(dt),
    contar: () => real?.contar() ?? { pedidas: ultimas.size, dibujadas: 0, fallidas: 0 },
    dibujadaDe: (key: string) => real?.dibujadaDe(key) ?? null,
  };
}
