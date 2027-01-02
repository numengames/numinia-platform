// horneado: the baked, instanced, fused and one-piece forms of a model file, each made once and kept until the file is let go.
import * as THREE from "three/webgpu";
import { hornearEscena } from "../hornear.ts";
import { decidirLOD } from "../lod-politica.ts";
import type { Fundido } from "../fundir.ts";
import type { Parte } from "../lotes.ts";
import type { Gltf, Pieza, Slot } from "./ranura.ts";
import type { Merge, Tools } from "./herramientas-modelos.ts";

export type Horneado = ReturnType<typeof crearHorneado>;

/** `distancia`: how far (m) a placed thing is from you; 0 while you are nowhere. */
export function crearHorneado(o: { distancia: (s: Slot) => number }) {
  // A model that does not animate (people of the world, quest things) is baked ONCE per file into one mesh per
  // material, in the pose it comes in: the house robot goes from 19 draw calls to 3. Copies share the geometry.
  const horneados = new Map<string, Pieza[] | null>();
  function hornear(model: string, raiz: THREE.Object3D, merge: Merge): Pieza[] | null {
    if (horneados.has(model)) return horneados.get(model)!;
    let out: Pieza[] | null = null;
    try { out = hornearEscena(raiz, merge); } catch (err) { console.warn(`[objetos] no pude hornear ${model}:`, err); out = null; } // E5: hornear.ts (positions as floats first)
    horneados.set(model, out);
    return out;
  }
  // N12: a model drawn whole (not baked) but that never moves inside (no clips, no skin, plain meshes): its parts as
  // they sit in the file, so its copies can be drawn instanced too (lotes.ts). null = it cannot (it animates or has
  // something an instanced mesh does not draw the same: skins, several materials on one mesh, lines, points, sprites).
  const enteros = new Map<string, Parte[] | null>();
  function partesEnteras(model: string, g: Gltf): Parte[] | null {
    if (enteros.has(model)) return enteros.get(model)!;
    let out: Parte[] | null = g.animations.length ? null : [];
    if (out) {
      g.scene.updateMatrixWorld(true);
      const inv = g.scene.parent ? g.scene.parent.matrixWorld.clone().invert() : new THREE.Matrix4(); // a copy carries the root's own transform too
      g.scene.traverseVisible((o) => {
        if (!out) return;
        const m = o as THREE.Mesh;
        if ((o as THREE.Line).isLine || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite || (m.isMesh && ((m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material) || m.morphTargetInfluences?.length))) { out = null; return; }
        if (m.isMesh) out.push({ geo: m.geometry, mat: m.material as THREE.Material, sombra: m.castShadow, sinSombra: !!m.userData.sinSombra || undefined, rel: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld) });
      });
      if (out && !(out as Parte[]).length) out = null;
    }
    enteros.set(model, out);
    return out;
  }
  // N15: a model that animates is fused ONCE per file (fundir.ts): one skinned mesh per look sharing one skeleton, so
  // each copy costs 1-3 draw calls instead of one per piece (the house robot: 19 -> 1). Looks and moves the same.
  const fundidos = new Map<string, Fundido | null>();
  function fundido(model: string, g: Gltf, clone: Tools["clone"], fundirAnimado: Tools["fundirAnimado"]): Fundido | null {
    if (fundidos.has(model)) return fundidos.get(model)!;
    let f: Fundido | null = null;
    try { f = g.animations.length ? fundirAnimado(clone(g.scene), g.animations) : null; } catch (err) { console.warn(`[objetos] no pude fundir ${model}:`, err); f = null; }
    fundidos.set(model, f);
    return f;
  }
  // J14: farther than LOD_LEJOS_M, a baked figure drops to ONE piece (one draw call, one flat-shaded colour
  // per baked part, no texture): the house robot goes 3 -> 1 while it is far enough not to show the loss.
  // Reuses hornear()'s parts (already in the model's local space) instead of walking the glTF again.
  const horneadosPieza = new Map<string, Pieza | null>();
  function hornearPieza(model: string, partes: Pieza[] | null, merge: Merge): Pieza | null {
    if (horneadosPieza.has(model)) return horneadosPieza.get(model)!;
    let out: Pieza | null = null;
    if (partes && partes.length) {
      try {
        const coloreadas = partes.map(({ geo, mat }) => {
          const g = geo.clone();
          g.deleteAttribute("uv"); // one flat colour per part: no texture to sample
          const base = (Array.isArray(mat) ? mat[0] : mat) as THREE.MeshStandardMaterial;
          const c = base.color ?? new THREE.Color(0xffffff);
          const n = g.attributes.position.count, col = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
          g.setAttribute("color", new THREE.BufferAttribute(col, 3));
          return g;
        });
        const geo = coloreadas.length === 1 ? coloreadas[0] : merge(coloreadas);
        if (geo) {
          geo.computeBoundingSphere(); geo.computeBoundingBox();
          out = { geo, mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), sombra: partes.some((p) => p.sombra), sinSombra: partes.every((p) => p.sinSombra) || undefined };
        }
      } catch (err) { console.warn(`[objetos] no pude hornear en una pieza ${model}:`, err); out = null; }
    }
    horneadosPieza.set(model, out);
    return out;
  }
  /** Builds the Object3D a Slot shows for a set of baked parts (one Mesh each, sharing geometry across copies). */
  function representacion(piezas: Pieza[]): THREE.Object3D {
    const g = new THREE.Group();
    for (const p of piezas) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = p.sombra; if (p.sinSombra) m.userData.sinSombra = true; g.add(m); }
    return g;
  }
  /** J14: a baked figure beyond LOD_LEJOS_M shows its one-piece LOD; up close, its baked parts. Hysteresis
   * (lod-politica.ts) stops it flipping at the edge of the band. Called once per frame per baked thing. */
  function actualizarLOD(s: Slot): void {
    if (!s.piezaLejos || !s.piezaCerca) return;
    const d = o.distancia(s);
    const nuevo = s.want.color || s.want.tela ? "cerca" : decidirLOD(d, s.lod); // a thing coloured after loading: back to its baked parts, the only ones pintar() can tint
    if (nuevo === s.lod) return;
    s.lod = nuevo;
    s.group.clear();
    s.group.add(representacion(nuevo === "lejos" ? [s.piezaLejos] : s.piezaCerca));
  }
  return {
    hornear, partesEnteras, fundido, hornearPieza, representacion, actualizarLOD,
    /** What the file `clave` has baked: its fused tree and its own parts (for liberarModelo). */
    restos(clave: string): { escena: THREE.Object3D | undefined; piezas: Pieza[] } {
      const pieza = horneadosPieza.get(clave);
      return { escena: fundidos.get(clave)?.escena, piezas: [...(horneados.get(clave) ?? []), ...(pieza ? [pieza] : [])] };
    },
    olvidar(clave: string): void { for (const m of [horneados, enteros, fundidos, horneadosPieza] as Map<string, unknown>[]) m.delete(clave); },
  };
}
