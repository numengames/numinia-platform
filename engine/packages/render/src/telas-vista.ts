// telas-vista (TEX1): the always-present face of the fabrics. The real code (telas.ts: the loader, the materials, the texture
// coordinates) and the textures are fetched with the first thing that wears a fabric, so a world without fabrics downloads neither
// and the first load stays light (same pattern as dardos-vista.ts). Until it arrives a thing keeps its own material; when it arrives,
// only the meshes still asking for that fabric are dressed. This file is in the first load: keep it tiny (claveTela lives here for that
// reason: the page needs the key at once; the rest of the maths, telas-politica.ts, arrives with telas.ts).
import type * as THREE from "three/webgpu";
import type { Nivel } from "./calidad.ts";
import type { OpcionesTelas, Telas } from "./telas.ts";

export type OpcionesVistaTelas = OpcionesTelas;

/** The cache key of a dressed mesh: the fabric and the scale in 6 % steps (log scale), so dragging the scale handle does not
 * rebuild the texture coordinates on every frame, yet the weave size is never more than ~3 % off. */
export function claveTela(id: string, sx: number, sy: number, sz: number): string {
  const paso = (v: number) => Math.round(Math.log(Math.max(1e-3, Math.abs(v))) * 16);
  return `${id}|${paso(sx)}|${paso(sy)}|${paso(sz)}`;
}

export function vistaTelas(h: OpcionesVistaTelas) {
  let real: Telas | null = null, carga: Promise<Telas | null> | null = null;
  const deseada = new WeakMap<THREE.Mesh, string>(); // mesh -> the key it wants now (a later call, or undressing, overrides it)
  const cargar = (): Promise<Telas | null> => (carga ??= import("./telas.ts").then((m) => (real = m.crearTelas(h))).catch((e) => { carga = null; console.warn(`[telas] no se pudo cargar las telas: ${(e as Error)?.message ?? e}`); return null; })); // i18n-ok: developer log
  return {
    /** Dress `m` (a mesh of the thing whose root is `raiz`, drawn at scale `esc`) in the fabric `id`; `clave` says which scale it was made for. */
    poner(m: THREE.Mesh, id: string, raiz: THREE.Object3D, esc: readonly [number, number, number], clave: string): void {
      deseada.set(m, clave);
      if (real) { void real.poner(m, id, raiz, esc, clave); return; }
      void cargar().then((r) => { if (r && deseada.get(m) === clave) void r.poner(m, id, raiz, esc, clave); });
    },
    /** Take the fabric off `m` (its own material is the caller's to put back). Nothing to do when the code never arrived. */
    quitar(m: THREE.Mesh): void { deseada.delete(m); real?.quitar(m); },
    /** For checks and the budget: what is resident now (empty before the first fabric is asked for). */
    estado(): { telas: string[]; texturas: number; bytes: number; mallas: number; nivel: Nivel | null; tope: number; cargado: boolean } {
      return real ? { ...real.estado(), cargado: true } : { telas: [], texturas: 0, bytes: 0, mallas: 0, nivel: null, tope: 0, cargado: false };
    },
  };
}
