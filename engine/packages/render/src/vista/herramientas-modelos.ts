// herramientas-modelos: the glTF loader and its helpers, fetched once, with the first thing that needs them.
import type * as THREE from "three/webgpu";
import { prepararGltf } from "../gltf.ts";
import { urlDeNivel } from "../calidad.ts";
import { vestirSiMarcado } from "../flujo-marca.ts";
import type { Nivel } from "../calidad.ts";
import type { fundirAnimado } from "../fundir.ts";
import type { crearQuietos } from "../fundir-quietos.ts";
import type { Gltf } from "./ranura.ts";

export type Merge = (gs: THREE.BufferGeometry[]) => THREE.BufferGeometry | null;
export type Tools = { load: (url: string) => Promise<Gltf>; clone: (o: THREE.Object3D) => THREE.Object3D; merge: Merge; fundirAnimado: typeof fundirAnimado; quietoDe: ReturnType<typeof crearQuietos> }; // the two fusers arrive with the loader: a world with no model never downloads them (fundir.ts, fundir-quietos.ts)

// the glTF loader (~26 kB gz) arrives only when the first thing does: a world without things never downloads it
export function crearHerramientas(o: { nivel: () => Nivel; reducido?: () => boolean; leer?: (url: string) => Promise<ArrayBuffer | null> }): () => Promise<Tools> {
  const flow = { nivel: o.nivel, reducido: o.reducido ?? (() => false) };
  let tools: Promise<Tools> | null = null;
  const getTools = () => (tools ??= Promise.all([import("three/addons/loaders/GLTFLoader.js"), import("three/addons/utils/SkeletonUtils.js"), import("three/addons/utils/BufferGeometryUtils.js"), import("../fundir.ts"), import("../fundir-quietos.ts")])
    .then(async ([g, u, b, fu, qu]) => { const l = await prepararGltf(new g.GLTFLoader()); return { load: async (ruta: string) => { const url = urlDeNivel(ruta, o.nivel()); const b = o.leer ? await o.leer(url) : null; const gltf = await (b ? l.parseAsync(b, "") : l.loadAsync(url)); await vestirSiMarcado(gltf.scene, flow); return gltf as unknown as Gltf; }, // M16: bytes the page already holds by hash (apps/plaza/manifiesto.ts), checked against the manifest; else the loader fetches
       clone: (o: THREE.Object3D) => u.clone(o as never) as unknown as THREE.Object3D, merge: (gs) => b.mergeGeometries(gs as never) as unknown as THREE.BufferGeometry | null, fundirAnimado: fu.fundirAnimado, quietoDe: qu.crearQuietos() /* E2: one without clips, one mesh per look (fundir-quietos.ts) */ }; }));
  return getTools;
}
