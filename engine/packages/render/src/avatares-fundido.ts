// avatares-fundido (DSH3): a per-avatar opacity for the drawn body, set only while a dash fades it and restored after. The avatar's own materials
// belong to the FILE (every copy of it shares them), so a fade never touches them: each copy gets its own transparent twin of each material,
// made once (the first time) and swapped in only while the opacity is below 1; the originals go back at 1. Nothing runs when no fade is alive.
// A twin is a plain `clone()` of the Lambert material with `transparent` on: one more pipeline variant for the whole page (shared by every
// copy; `preparar` makes it and lets the page compile it off the frame, so the first dash does not stall).
import * as THREE from "three/webgpu";

type Par = { malla: THREE.Mesh; originales: THREE.Material | THREE.Material[]; gemelos: THREE.Material | THREE.Material[] };
type Estado = { pares: Par[] | null; a: number };
const estados = new WeakMap<THREE.Object3D, Estado>();

function gemelo(m: THREE.Material): THREE.Material {
  const g = m.clone(); g.transparent = true; g.name = `${m.name}~fundido`; return g;
}
function construir(raiz: THREE.Object3D): Par[] {
  const hechos = new Map<THREE.Material, THREE.Material>();
  const de = (m: THREE.Material): THREE.Material => { let g = hechos.get(m); if (!g) { g = gemelo(m); hechos.set(m, g); } return g; };
  const pares: Par[] = [];
  raiz.traverse((o) => {
    const malla = o as THREE.Mesh;
    if (!malla.isMesh) return;
    pares.push({ malla, originales: malla.material, gemelos: Array.isArray(malla.material) ? malla.material.map(de) : de(malla.material) });
  });
  return pares;
}
function estadoDe(raiz: THREE.Object3D): Estado {
  let e = estados.get(raiz);
  if (!e) { e = { pares: null, a: 1 }; estados.set(raiz, e); raiz.userData.fundidoLimpiar = (liberar: boolean) => limpiar(raiz, liberar); }
  return e;
}

/** Put the avatar's body at opacity `a` (0..1). 1 restores its own materials. Cheap: a few material swaps the first time, a uniform write after. */
export function ponerOpacidad(raiz: THREE.Object3D, a: number): void {
  const e = estadoDe(raiz);
  if (a >= 1) { if (e.a < 1) limpiar(raiz, false); return; }
  e.pares ??= construir(raiz);
  if (e.a >= 1) for (const p of e.pares) p.malla.material = p.gemelos as THREE.Material;
  e.a = a;
  for (const p of e.pares) for (const g of Array.isArray(p.gemelos) ? p.gemelos : [p.gemelos]) g.opacity = a;
}

/** The twins of this avatar, in place (for the page to compile them ahead). Makes them if needed; the own materials stay on the body. */
export function preparar(raiz: THREE.Object3D): THREE.Material[] {
  const e = estadoDe(raiz); e.pares ??= construir(raiz);
  const lista = new Set<THREE.Material>();
  for (const p of e.pares) for (const g of Array.isArray(p.gemelos) ? p.gemelos : [p.gemelos]) lista.add(g);
  return [...lista];
}

/** Put the own materials back; `liberar` also frees the twins (the copy is going away for good). Called by the avatar code when a copy is dropped or pooled. */
export function limpiar(raiz: THREE.Object3D, liberar: boolean): void {
  const e = estados.get(raiz);
  if (!e?.pares) return;
  for (const p of e.pares) p.malla.material = p.originales as THREE.Material;
  e.a = 1;
  if (liberar) { const libres = new Set<THREE.Material>(); for (const p of e.pares) for (const g of Array.isArray(p.gemelos) ? p.gemelos : [p.gemelos]) libres.add(g); for (const g of libres) g.dispose(); e.pares = null; }
}
