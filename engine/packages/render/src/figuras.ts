// figuras: standing figures — a house avatar (VRM) drawn as a still person at a place (the training dummies, features/lucha/figuras.ts).
// The heavy half (this file: the VRM loader and the clones) is fetched by figuras-vista.ts with the first figure asked for, so a world
// without one never downloads it and the first load stays light. A figure is posed ONCE (arms down, hands relaxed); nothing runs per
// frame while it stands, and a blow's lean back (about 0.4 s) is the only thing `actualizar` does. It shares the avatars' file
// loader (avatares-vrm.ts), so a file the avatars already fetched comes from the browser's cache.
import * as THREE from "three/webgpu";
import { ajustarMarcha, copiar, crearCargador, manosRelajadas, nuevoAjuste, soltar } from "./avatares-vrm.ts";
import type { Copia, Plantilla } from "./avatares-vrm.ts";
import { BRAZOS_RAD, GOLPE_S, escalaPara, inclinacion } from "./figuras-medidas.ts";
export { BRAZOS_RAD, GOLPE_RAD, GOLPE_S, CORONA, escalaPara, inclinacion } from "./figuras-medidas.ts";

/** What a figure is asked to be: the avatar file, where its feet stand (m), its heading (degrees, 0 = +z) and its height (m, the top of the head). */
export type FiguraPed = { url: string; x: number; y: number; z: number; ry: number; alto: number };
type Viva = { c: Copia; g: THREE.Group; ped: FiguraPed; restante: number; ruta: string };

export function crearFiguras(h: { world: THREE.Object3D; compilar?: (o: THREE.Object3D) => Promise<unknown> }) {
  const carga = crearCargador();
  const plantillas = new Map<string, Promise<Plantilla | null>>();
  const vivas = new Map<string, Viva>();
  const pedidas = new Map<string, { ped: FiguraPed; listo?: () => void }>();
  const fallidas = new Set<string>();
  const golpeadas = new Set<string>();

  const plantilla = (url: string): Promise<Plantilla | null> => {
    let p = plantillas.get(url);
    if (!p) { p = carga.modelo(url).catch((e) => { fallidas.add(url); console.warn(`[figuras] no se pudo cargar ${url}: ${(e as Error)?.message ?? e}`); return null; }); plantillas.set(url, p); } // i18n-ok: developer log
    return p;
  };
  const colocar = (v: Viva, ped: FiguraPed, p: Plantilla) => {
    v.ped = ped;
    v.g.position.set(ped.x, ped.y, ped.z);
    v.g.rotation.y = (ped.ry * Math.PI) / 180;
    v.g.scale.setScalar(escalaPara(p.cabeza, ped.alto));
  };
  const quitar = (key: string) => {
    pedidas.delete(key); golpeadas.delete(key);
    const v = vivas.get(key);
    if (!v) return;
    vivas.delete(key);
    v.g.removeFromParent();
    soltar(v.c);
  };
  async function vestir(key: string, ped: FiguraPed, p: Plantilla): Promise<void> {
    const c = copiar(p);
    ajustarMarcha(c, nuevoAjuste(), { caderaMin: undefined, rebote: 1, brazos: BRAZOS_RAD, quieta: 0, alfa: 0 }); // the arms down, once
    manosRelajadas(c, 1);                                                                                                // the fingers loosely curled
    c.humanoid.update();
    const g = new THREE.Group();
    g.name = `forma:${key}`; g.userData.pulsable = true; // a click on it is a click on `key` (view.pickThing)
    g.add(c.raiz);
    const v: Viva = { c, g, ped, restante: 0, ruta: ped.url };
    colocar(v, ped, p);
    g.updateMatrixWorld(true);
    // compile its shaders away from the camera before it is shown: a first draw that compiles stalls the page
    g.traverse((x) => { x.frustumCulled = false; });
    await h.compilar?.(g).catch(() => {});
    g.traverse((x) => { x.frustumCulled = true; });
    if (pedidas.get(key)?.ped.url !== ped.url) { soltar(c); return; } // asked for something else (or taken away) meanwhile
    vivas.set(key, v);
    h.world.add(g);
  }

  return {
    /** Ask for a figure (or move the one drawn); true = it is drawn now. `listo` is called once when its file arrived or failed. */
    poner(key: string, ped: FiguraPed | null, listo?: () => void): boolean {
      if (!ped) { quitar(key); return false; }
      const v = vivas.get(key);
      if (v && v.ruta === ped.url) {
        const mismo = v.ped.x === ped.x && v.ped.y === ped.y && v.ped.z === ped.z && v.ped.ry === ped.ry && v.ped.alto === ped.alto;
        if (!mismo) void plantilla(ped.url).then((p) => { if (p && vivas.get(key) === v) colocar(v, ped, p); });
        return true;
      }
      if (v) quitar(key);
      if (fallidas.has(ped.url)) return false;
      const antes = pedidas.get(key);
      pedidas.set(key, { ped, listo });
      if (!antes || antes.ped.url !== ped.url) {
        void plantilla(ped.url).then(async (p) => {
          if (p && pedidas.get(key)?.ped.url === ped.url && !vivas.has(key)) await vestir(key, pedidas.get(key)!.ped, p).catch((e) => { fallidas.add(ped.url); console.warn(`[figuras] ${key}: ${(e as Error)?.message ?? e}`); }); // i18n-ok: developer log
          const q = pedidas.get(key);
          if (q?.ped.url === ped.url) q.listo?.();
        });
      }
      return false;
    },
    /** A blow: the figure leans back for GOLPE_S seconds (nothing happens while it is not drawn). */
    golpe(key: string): void {
      const v = vivas.get(key);
      if (!v) return;
      v.restante = GOLPE_S; golpeadas.add(key);
    },
    /** Once a frame; free while nobody is hit. */
    actualizar(dt: number): void {
      if (!golpeadas.size) return;
      for (const key of golpeadas) {
        const v = vivas.get(key);
        if (!v) { golpeadas.delete(key); continue; }
        v.restante = Math.max(0, v.restante - dt);
        const sp = v.c.humanoid.getNormalizedBoneNode("spine");
        if (sp) {
          const e = v.c.plantilla.vrm.meta.metaVersion === "0" ? -1 : 1; // a VRM 0.x rig keeps its own frame: written for +z, mirrored
          sp.quaternion.setFromAxisAngle(_x, -e * inclinacion(v.restante));
          v.c.humanoid.update();
        }
        if (v.restante <= 0) golpeadas.delete(key);
      }
    },
    /** For checks: figures asked for and drawn. */
    contar: () => ({ pedidas: pedidas.size, dibujadas: vivas.size, fallidas: fallidas.size }),
    /** For checks: where a figure stands and how big it is drawn, or null. */
    dibujadaDe(key: string): { x: number; y: number; z: number; escala: number; ry: number } | null {
      const g = vivas.get(key)?.g;
      return g ? { x: g.position.x, y: g.position.y, z: g.position.z, escala: g.scale.x, ry: g.rotation.y } : null;
    },
  };
}
const _x = new THREE.Vector3(1, 0, 0);
