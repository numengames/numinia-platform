// telas (TEX1): dresses the meshes of a placed thing in a fabric (cotton, linen, wool, denim, leather, velvet, canvas, corduroy).
// Fetched with the first thing that wears one (telas-vista.ts), so a world without fabrics never downloads it. The formulas
// (texture density in metres, tier limits, memory) are telas-politica.ts, tested; this file only loads and paints them.
//  - One material per fabric, shared by every mesh that wears it; its textures are loaded on the first use and disposed when
//    the last mesh stops wearing it (video memory goes back down).
//  - The mesh keeps its own geometry untouched: the dressed one is a light copy that shares the vertex buffers and owns only
//    its texture coordinates (so a copy of the same model at another scale gets its own).
//  - Phones: colour map only, no sheen (conRelieve / conLustre); a tier holds at most TELAS_MAX fabrics at once.
import * as THREE from "three/webgpu";
import type { Nivel } from "./calidad.ts";
import { TELAS_MAX, TELA_PX, anisotropia, conLustre, conRelieve, uvEnMundo } from "./telas-politica.ts";
import type { Tela } from "./telas-politica.ts";
import type { Fluyente } from "./flujo.ts";

export type OpcionesTelas = { catalogo: () => Promise<Record<string, Tela>>; url: (fichero: string) => string; nivel: () => Nivel };
type Vestido = { id: string; clave: string };

export function crearTelas(h: OpcionesTelas) {
  let catalogo: Promise<Record<string, Tela>> | null = null;
  const texturas = new Map<string, Promise<THREE.Texture>>();
  const materiales = new Map<string, Promise<THREE.Material | null>>();
  const listos = new Map<string, { mat: THREE.Material; tex: THREE.Texture[]; nombres: string[] }>(); // what is resident right now (for the count and for dispose)
  const usos = new Map<string, Set<THREE.Mesh>>();
  const puestos = new WeakMap<THREE.Mesh, Vestido>();
  const pendientes = new WeakMap<THREE.Mesh, symbol>();
  const waiting = new Map<string, number>(); // Multiple meshes can be awaiting the same texture.
  const unaVez = new Set<string>(); // refusals already said

  const textura = (nombre: string, color: boolean): Promise<THREE.Texture> => {
    let p = texturas.get(nombre);
    if (!p) {
      p = new THREE.TextureLoader().loadAsync(h.url(nombre)).then((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = anisotropia(h.nivel());
        return t;
      });
      texturas.set(nombre, p);
    }
    return p;
  };

  function material(id: string, d: Tela): Promise<THREE.Material | null> {
    let p = materiales.get(id);
    if (!p) {
      const nivel = h.nivel();
      p = Promise.all([textura(d.color, true), conRelieve(nivel) && d.normal ? textura(d.normal, false) : Promise.resolve(null)]).then(([map, nm]) => {
        const lustre = !!d.brillo && conLustre(nivel);
        const mat: THREE.MeshStandardMaterial = lustre
          ? new THREE.MeshPhysicalMaterial({ map, roughness: d.rugosidad, metalness: 0, sheen: d.brillo, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xffffff) })
          : new THREE.MeshStandardMaterial({ map, roughness: d.rugosidad, metalness: 0 });
        if (nm) mat.normalMap = nm;
        mat.name = `tela:${id}`;
        mat.userData.junta = true; // the still meshes that wear it are drawn together (juntos.ts)
        listos.set(id, { mat, tex: nm ? [map, nm] : [map], nombres: nm ? [d.color, d.normal] : [d.color] });
        return mat;
      }).catch((e) => { materiales.delete(id); texturas.delete(d.color); texturas.delete(d.normal); console.warn(`[telas] no se pudo cargar la tela ${id}: ${(e as Error)?.message ?? e}`); return null; }); // i18n-ok: developer log
      materiales.set(id, p);
    }
    return p;
  }

  function releaseUnused(id: string): void {
    if (waiting.has(id) || usos.has(id)) return;
    const r = listos.get(id);
    if (!r) return;
    r.mat.dispose();
    for (const t of r.tex) t.dispose();
    for (const name of r.nombres) texturas.delete(name);
    listos.delete(id); materiales.delete(id);
  }

  function soltarUso(m: THREE.Mesh): void {
    const v = puestos.get(m);
    if (!v) return;
    puestos.delete(m);
    const set = usos.get(v.id);
    set?.delete(m);
    if (set && set.size === 0) { // nobody wears it any more: its video memory goes back
      usos.delete(v.id);
      releaseUnused(v.id);
    }
  }

  /** Back to the mesh's own geometry (its material is the page's to put back: index.ts pintar). */
  function quitar(m: THREE.Mesh): void {
    pendientes.delete(m);
    const propia = m.userData.geoPropia as THREE.BufferGeometry | undefined;
    if (propia && m.geometry !== propia) { m.geometry.dispose(); m.geometry = propia; } // the dressed copy's own uv goes back too
    soltarUso(m);
  }

  /** Dress `m` (a mesh of the thing whose root is `raiz`, drawn at scale `esc`) in the fabric `id`. */
  async function poner(m: THREE.Mesh, id: string, raiz: THREE.Object3D, esc: readonly [number, number, number], clave: string): Promise<void> {
    const ya = puestos.get(m);
    if (ya && ya.clave === clave) { pendientes.delete(m); return; }
    const request = Symbol();
    pendientes.set(m, request);
    catalogo ??= h.catalogo();
    const cat = await catalogo.catch(() => ({} as Record<string, Tela>));
    if (pendientes.get(m) !== request) return;
    const d = cat[id];
    if (!d) { if (!unaVez.has(id)) { unaVez.add(id); console.warn(`[telas] la tela «${id}» no está en el catálogo`); } return; } // i18n-ok: developer log
    if (!listos.has(id) && !materiales.has(id) && new Set([...listos.keys(), ...materiales.keys()]).size >= TELAS_MAX[h.nivel()]) return; // the tier's limit: it keeps its own material
    waiting.set(id, (waiting.get(id) ?? 0) + 1);
    const mat = await material(id, d);
    const remaining = waiting.get(id)! - 1;
    if (remaining) waiting.set(id, remaining); else waiting.delete(id);
    if (!mat || pendientes.get(m) !== request) { releaseUnused(id); return; }
    pendientes.delete(m);
    const g0 = (m.userData.geoPropia ??= m.geometry) as THREE.BufferGeometry;
    const pos = g0.getAttribute("position");
    if (!pos) { releaseUnused(id); return; }
    if (!g0.getAttribute("normal")) g0.computeVertexNormals();
    const nor = g0.getAttribute("normal");
    raiz.updateWorldMatrix(true, false); m.updateWorldMatrix(true, false);
    const rel = new THREE.Matrix4().copy(raiz.matrixWorld).invert().multiply(m.matrixWorld);
    const uv = uvEnMundo(pos.array as ArrayLike<number>, nor.array as ArrayLike<number>, esc, d.metros, rel.elements);
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(g0.attributes)) if (k !== "uv") g.setAttribute(k, g0.getAttribute(k));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    if (g0.index) g.setIndex(g0.index);
    for (const gr of g0.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    if (g0.boundingSphere) g.boundingSphere = g0.boundingSphere.clone();
    if (g0.boundingBox) g.boundingBox = g0.boundingBox.clone();
    const antes = m.geometry;
    m.geometry = g;
    if (antes !== g0) antes.dispose(); // the previous dressed copy (own uv); the shared buffers come back on the next draw
    if (ya && ya.id !== id) soltarUso(m); // it wore another fabric: that one is let go (and freed when it was the last)
    const propio = m.userData.propio as Fluyente | Fluyente[] | undefined;
    // Keep the original groups only when a pattern needs their boundaries.
    // Plain fabrics still use a single material and can be batched.
    if (Array.isArray(propio)) {
      m.material = g.groups.length && propio.some(p => p.sobre) ? propio.map(p => p.sobre?.(mat) ?? mat) : mat;
    } else m.material = propio?.sobre?.(mat) ?? mat;
    puestos.set(m, { id, clave });
    let set = usos.get(id); if (!set) usos.set(id, (set = new Set()));
    set.add(m);
  }

  return {
    poner, quitar,
    /** For checks and the budget: what is resident now. `bytes` = video memory of the textures (RGBA8 with mips, from the real size of each). */
    estado(): { telas: string[]; texturas: number; bytes: number; mallas: number; nivel: Nivel; tope: number } {
      let bytes = 0, texs = 0;
      for (const r of listos.values()) for (const t of r.tex) { texs++; const im = t.image as { width?: number; height?: number } | undefined; bytes += Math.round((im?.width ?? TELA_PX) * (im?.height ?? TELA_PX) * 4 * (4 / 3)); }
      let mallas = 0; for (const s of usos.values()) mallas += s.size;
      const nivel = h.nivel();
      return { telas: [...listos.keys()].sort(), texturas: texs, bytes, mallas, nivel, tope: TELAS_MAX[nivel] };
    },
  };
}
export type Telas = ReturnType<typeof crearTelas>;
