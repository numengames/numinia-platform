// juntos: small meshes of the world that a frame draws in one call each way. Every picture sign has its own texture, and
// every floor mark, AI ring or dressed block is its own mesh, so a street of them was a draw call each (twice with
// shadows). Here, the meshes that share a material are written into ONE mesh (in world space), and the pictures of the
// signs are first copied into shared pages so they share a material too. The sources stay where they are (picking, the
// gizmo, outlines and the map read them); index.ts hides them only while the frame is drawn, as it does for lotes.
import * as THREE from "three/webgpu";

/** Longest side (px) a picture may have to go into a page; bigger ones keep their own texture. */
export const ROTULO_LADO_MAX = 1024;
/** Largest page side (px), and the pixels around each picture that repeat its edge (no bleeding between neighbours). */
export const PAGINA_LADO = 2048, MARGEN_PX = 2;

export type Hueco = { pagina: number; x: number; y: number };
export type Paginas = { huecos: Hueco[]; paginas: { w: number; h: number }[] };

/** Shelf packing, tallest first; each page is only as big as what it holds. `x`, `y` = the picture's corner, inside its margin.
 * Several page widths are tried and the one wasting the least video memory wins (fewest pages first). */
export function empaquetar(tam: readonly { w: number; h: number }[]): Paginas {
  const minimo = Math.max(0, ...tam.map((t) => t.w + 2 * MARGEN_PX));
  const area = (p: Paginas) => p.paginas.reduce((n, q) => n + q.w * q.h, 0);
  let mejor = estantes(tam, PAGINA_LADO);
  for (let ancho = minimo; ancho < PAGINA_LADO; ancho += 32) {
    const p = estantes(tam, ancho);
    if (p.paginas.length <= mejor.paginas.length && area(p) < area(mejor)) mejor = p;
  }
  return mejor;
}
function estantes(tam: readonly { w: number; h: number }[], ancho: number): Paginas {
  const huecos: Hueco[] = new Array(tam.length), paginas: Paginas["paginas"] = [];
  let x = 0, y = 0, fila = 0, p = -1;
  for (const i of tam.map((_, i) => i).sort((a, b) => tam[b].h - tam[a].h || tam[b].w - tam[a].w || a - b)) {
    const w = tam[i].w + 2 * MARGEN_PX, h = tam[i].h + 2 * MARGEN_PX;
    if (x + w > ancho) { x = 0; y += fila; fila = 0; }
    if (p < 0 || y + h > PAGINA_LADO) { paginas.push({ w: 0, h: 0 }); p++; x = y = fila = 0; }
    huecos[i] = { pagina: p, x: x + MARGEN_PX, y: y + MARGEN_PX };
    x += w; fila = Math.max(fila, h);
    paginas[p].w = Math.max(paginas[p].w, x); paginas[p].h = Math.max(paginas[p].h, y + h);
  }
  return { huecos, paginas };
}

type Union = { malla: THREE.Mesh<THREE.BufferGeometry, THREE.Material>; firma: number[]; onDispose: () => void };

/** One mesh per key, rewritten only when a source moves, changes or comes and goes. */
export function crearUniones(padre: THREE.Object3D) {
  const raiz = new THREE.Group();
  raiz.name = "juntos"; raiz.visible = false; // shown only while the frame is drawn (index.ts)
  padre.add(raiz);
  const uniones = new Map<THREE.Material, Union>();
  const v = new THREE.Vector3(), normal = new THREE.Matrix3(), firma: number[] = [];

  function escribir(u: Union, fuentes: THREE.Mesh[]): void {
    firma.length = 0;
    for (const m of fuentes) { firma.push(m.id, m.geometry.id); for (const e of m.matrixWorld.elements) firma.push(e); }
    if (firma.length === u.firma.length && firma.every((x, i) => x === u.firma[i])) return;
    u.firma = firma.slice();
    let nv = 0, ni = 0;
    for (const m of fuentes) { nv += m.geometry.attributes.position.count; ni += (m.geometry.index ?? m.geometry.attributes.position).count; } // no index: its vertices in order
    const primera = fuentes[0].geometry.attributes, nombres = Object.keys(primera);
    let g = u.malla.geometry;
    if ((g.attributes.position?.count ?? 0) < nv || (g.index?.count ?? 0) < ni) {
      g.dispose(); g = u.malla.geometry = new THREE.BufferGeometry();
      for (const k of nombres) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(nv * primera[k].itemSize), primera[k].itemSize));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(ni), 1));
    }
    const idx = g.index!;
    let base = 0, n = 0;
    const caja = new THREE.Box3();
    for (const m of fuentes) {
      const a = m.geometry.attributes, i0 = m.geometry.index;
      normal.getNormalMatrix(m.matrixWorld);
      for (const k of nombres) {
        const de = a[k] as THREE.BufferAttribute, en = g.attributes[k] as THREE.BufferAttribute;
        for (let i = 0; i < de.count; i++) {
          if (k === "position") { v.fromBufferAttribute(de, i).applyMatrix4(m.matrixWorld); caja.expandByPoint(v); en.setXYZ(base + i, v.x, v.y, v.z); }
          else if (k === "normal") { v.fromBufferAttribute(de, i).applyMatrix3(normal).normalize(); en.setXYZ(base + i, v.x, v.y, v.z); }
          else for (let c = 0; c < de.itemSize; c++) en.setComponent(base + i, c, de.getComponent(i, c));
        }
      }
      for (let i = 0, fin = (i0 ?? a.position).count; i < fin; i++) idx.setX(n++, base + (i0 ? i0.getX(i) : i));
      base += a.position.count;
    }
    for (const k of nombres) g.attributes[k].needsUpdate = true;
    idx.needsUpdate = true;
    g.setDrawRange(0, n);
    g.boundingBox = caja;
    g.boundingSphere = caja.getBoundingSphere(g.boundingSphere ?? new THREE.Sphere());
  }

  function quitar(mat: THREE.Material): void {
    const u = uniones.get(mat);
    if (!u) return;
    mat.removeEventListener("dispose", u.onDispose);
    uniones.delete(mat);
    u.malla.removeFromParent(); u.malla.geometry.dispose();
  }

  return {
    raiz,
    quitar,
    empezar(): void { for (const u of uniones.values()) u.malla.visible = false; },
    /** Draw these meshes (same material, same attributes) as one. Their world matrices must be up to date. */
    dibujar(mat: THREE.Material, fuentes: THREE.Mesh[]): void {
      let u = uniones.get(mat);
      if (!u) {
        const malla = new THREE.Mesh(new THREE.BufferGeometry(), mat);
        const f = fuentes[0], sombra = !f.userData.sinSombra;
        malla.name = "junto"; malla.raycast = () => {}; malla.renderOrder = f.renderOrder;
        // as entorno.marcarSombras() would leave it a second later: born that way, its program links only once
        malla.castShadow = malla.receiveShadow = sombra; if (!sombra) malla.userData.sinSombra = true;
        raiz.add(malla);
        const onDispose = () => quitar(mat);
        mat.addEventListener("dispose", onDispose);
        uniones.set(mat, (u = { malla, firma: [], onDispose }));
      }
      u.malla.visible = true;
      escribir(u, fuentes);
    },
  };
}

type Imagen = CanvasImageSource & { width: number; height: number };
type Lienzo = { width: number; height: number; getContext(tipo: "2d"): CanvasRenderingContext2D | null };
type Plano = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
/** A plane that moved into a page: what it had before, to give it back when the pages are made again. */
type Adoptado = { mapa: THREE.Texture; uv: ArrayLike<number>; geometria: number; pagina: number };

/** The pages of the signs. A plane in a page wears the page's picture and UVs itself, so its own texture leaves the
 * video memory for good (a compile of the whole world, or a plane drawn alone while carried, uses the page too). */
export function crearPaginas(uniones: ReturnType<typeof crearUniones>, lienzo: () => Lienzo = () => document.createElement("canvas")) {
  const paginas: { mat: THREE.MeshBasicMaterial; lienzo: Lienzo }[] = [];
  const adoptados = new Map<THREE.Mesh, Adoptado>();
  let firma = "";

  /** The still picture of a plane that may share a page, or null (too big, a video, or a material that is not plain). */
  function mapaDe(m: THREE.Mesh): THREE.Texture | null {
    const mat = m.material as THREE.MeshBasicMaterial, a = adoptados.get(m), t = (a && enPagina(m, a) ? a.mapa : mat.map) as (THREE.Texture & { isVideoTexture?: boolean }) | null;
    const img = t?.image as Imagen | undefined;
    if (!t || t.isVideoTexture || !img?.width || !img.height || mat.transparent || mat.color.getHex() !== 0xffffff || !m.geometry.index) return null;
    return Math.max(img.width, img.height) <= ROTULO_LADO_MAX ? t : null;
  }
  /** Is `m` still wearing its page? Not if something gave it another picture since. */
  const enPagina = (m: THREE.Mesh, a: Adoptado) => (m.material as THREE.MeshBasicMaterial).map === paginas[a.pagina].mat.map;
  /** Give a plane its own UVs back, and its own picture unless it already has a newer one. */
  function devolver(m: THREE.Mesh, a: Adoptado): void {
    if (enPagina(m, a)) (m.material as THREE.MeshBasicMaterial).map = a.mapa;
    const uv = m.geometry.attributes.uv as THREE.BufferAttribute;
    if (m.geometry.id === a.geometria) { (uv.array as Float32Array).set(a.uv); uv.needsUpdate = true; }
    adoptados.delete(m);
  }
  function soltar(): void {
    for (const [m, a] of adoptados) devolver(m, a);
    for (const p of paginas) { uniones.quitar(p.mat); p.mat.map?.dispose(); p.mat.dispose(); p.lienzo.width = p.lienzo.height = 1; }
    paginas.length = 0;
  }
  function construir(planos: Plano[]): void {
    soltar();
    const texturas = [...new Set(planos.map((m) => m.material.map!))];
    if (texturas.length < 2) return;
    const tam = texturas.map((t) => ({ w: (t.image as Imagen).width, h: (t.image as Imagen).height }));
    const { huecos, paginas: medidas } = empaquetar(tam);
    for (const m of medidas) {
      const c = lienzo(); c.width = m.w; c.height = m.h;
      const tex = new THREE.CanvasTexture(c as HTMLCanvasElement);
      tex.colorSpace = THREE.SRGBColorSpace;
      paginas.push({ mat: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), lienzo: c });
    }
    texturas.forEach((t, i) => {
      const { w, h } = tam[i], s = huecos[i], g = paginas[s.pagina].lienzo.getContext("2d")!, img = t.image as Imagen;
      g.drawImage(img, s.x - MARGEN_PX, s.y - MARGEN_PX, w + 2 * MARGEN_PX, h + 2 * MARGEN_PX); // the margin: the edge stretched…
      g.drawImage(img, s.x, s.y, w, h);                                                          // …and the picture exactly over it
    });
    for (const m of planos) {
      const t = m.material.map!, i = texturas.indexOf(t), s = huecos[i], p = medidas[s.pagina], { w, h } = tam[i];
      const uv = m.geometry.attributes.uv as THREE.BufferAttribute;
      adoptados.set(m, { mapa: t, uv: uv.array.slice(), geometria: m.geometry.id, pagina: s.pagina });
      // a canvas texture is flipped: v = 1 is the top row of the canvas
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (s.x + uv.getX(k) * w) / p.w, 1 - (s.y + (1 - uv.getY(k)) * h) / p.h);
      uv.needsUpdate = true;
      m.material.map = paginas[s.pagina].mat.map;
      m.material.needsUpdate = true;
    }
    for (const t of texturas) t.dispose();
  }

  return {
    /** Once per frame, before it is drawn. `vivos` = every picture plane in the world (they decide what the pages hold);
     * `seVe` = is this one drawn this frame; `estable` = nothing is loading, so the pages may be made again. Returns the
     * planes the pages draw: the caller hides them for this frame. A picture not in a page yet draws itself. */
    dibujar(vivos: readonly THREE.Mesh[], seVe: (m: THREE.Mesh) => boolean, estable = true): THREE.Mesh[] {
      if (estable) {
        const caben: Plano[] = [];
        let nueva = "";
        for (const m of vivos) {
          const texture = mapaDe(m);
          if (!texture) continue;
          caben.push(m as Plano);
          nueva += `${m.id}.${m.geometry.id}.${texture.id}.${texture.version},`;
        }
        if (nueva !== firma) { firma = nueva; construir(caben); }
      }
      const porPagina: THREE.Mesh[][] = paginas.map(() => []), dibujados: THREE.Mesh[] = [];
      for (const m of vivos) {
        const a = adoptados.get(m);
        if (!a || !seVe(m)) continue;
        if (!enPagina(m, a) || m.geometry.id !== a.geometria) { devolver(m, a); continue; } // a new picture while loading: it draws itself
        m.updateWorldMatrix(true, false);
        porPagina[a.pagina].push(m); dibujados.push(m);
      }
      porPagina.forEach((fuentes, n) => { if (fuentes.length) uniones.dibujar(paginas[n].mat, fuentes); });
      return dibujados;
    },
    /** For checks: the size of each page. */
    medidas(): { w: number; h: number }[] { return paginas.map((p) => ({ w: p.lienzo.width, h: p.lienzo.height })); },
  };
}
