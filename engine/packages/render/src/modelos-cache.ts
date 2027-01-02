// modelos-cache: the graphics memory of models nobody places any more. A model file no thing shows and no load is
// working on stays for a short while (putting it back costs nothing), at most a few at a time; then its geometries and
// textures are disposed. «In use» is asked, not counted: two things of one file keep it while either one is there.
import type * as THREE from "three/webgpu";

/** Idle model files kept at most, and for how long. */
export const MODELOS_OCIOSOS_MAX = 8;
export const MARGEN_MS = 10_000;

export type OpcionesRetencion = {
  /** The model files held now. */
  claves: () => Iterable<string>;
  /** The files the placed things show now. */
  enUso: () => ReadonlySet<string>;
  /** Free this file: it must leave `claves()` before returning. */
  soltar: (clave: string) => void;
  tope?: number;
  margenMs?: number;
  ahora?: () => number;
  despues?: (f: () => void, ms: number) => void;
};

export function crearRetencion(o: OpcionesRetencion) {
  const tope = o.tope ?? MODELOS_OCIOSOS_MAX, margen = o.margenMs ?? MARGEN_MS;
  const ahora = o.ahora ?? (() => performance.now());
  const despues = o.despues ?? ((f: () => void, ms: number) => { setTimeout(f, ms); });
  const fijas = new Map<string, number>(); // loads and compilations at work on a file
  const ociosas = new Map<string, number>(); // file -> since when, oldest first
  let reloj = false;
  function revisar(): void {
    const t = ahora(), hay = new Set(o.claves()), usadas = o.enUso();
    const libre = (c: string) => hay.has(c) && !fijas.has(c) && !usadas.has(c);
    for (const c of ociosas.keys()) if (!libre(c)) ociosas.delete(c);
    for (const c of hay) if (!ociosas.has(c) && libre(c)) ociosas.set(c, t);
    for (const [c, desde] of ociosas) if (ociosas.size > tope || t - desde >= margen) { ociosas.delete(c); o.soltar(c); }
    const primera = ociosas.values().next();
    if (!reloj && !primera.done) { reloj = true; despues(() => { reloj = false; revisar(); }, Math.max(0, primera.value + margen - t)); }
  }
  return {
    revisar,
    /** Keep `clave` while work is under way; the returned function lets it go (calling it twice is harmless). */
    retener(clave: string): () => void {
      fijas.set(clave, (fijas.get(clave) ?? 0) + 1);
      ociosas.delete(clave);
      let suelta = false;
      return () => {
        if (suelta) return;
        suelta = true;
        const n = fijas.get(clave)! - 1;
        if (n) fijas.set(clave, n); else fijas.delete(clave);
        revisar();
      };
    },
  };
}

type Suelta = { geo: THREE.BufferGeometry; mat: THREE.Material };

/** Dispose everything a model file put in graphics memory: its trees and its baked parts. Returns the geometries freed. */
export function liberarModelo(arboles: readonly (THREE.Object3D | undefined)[], piezas: readonly Suelta[]): Set<THREE.BufferGeometry> {
  const geos = new Set<THREE.BufferGeometry>(), mats = new Set<THREE.Material>();
  for (const p of piezas) { geos.add(p.geo); mats.add(p.mat); }
  for (const a of arboles) a?.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !(o as THREE.Sprite).isSprite) geos.add(m.geometry); // a sprite's quad is shared by every sprite
    for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) mats.add(mat);
    (o as THREE.SkinnedMesh).skeleton?.dispose();
  });
  for (const g of geos) g.dispose();
  for (const mat of mats) {
    for (const [k, v] of Object.entries(mat)) if (k !== "envMap" && (v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose(); // the environment belongs to the world
    if (!mat.userData.colorEnVertices) mat.dispose(); // those are shared between models (fundir-quietos.ts)
  }
  return geos;
}

/** What one copy owns on top of its model: its painted materials and the bone texture of its skeleton. */
export function liberarCopia(raiz: THREE.Object3D, desvestir?: (m: THREE.Mesh) => void): void {
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // a dressed mesh (telas.ts) has its own geometry to free; the fabric's material is shared and stays with telas
    const vestida = m.userData.geoPropia && m.geometry !== m.userData.geoPropia ? m.geometry : null;
    desvestir?.(m);
    // The wardrobe normally restores the original and releases its UV copy.
    if (vestida && m.geometry === vestida) vestida.dispose();
    const propio = m.userData.propio as THREE.Material | undefined;
    if (propio && m.material !== propio) { if (!vestida) (m.material as THREE.Material).dispose(); m.material = propio; }
    (m as THREE.SkinnedMesh).skeleton?.dispose();
  });
}
