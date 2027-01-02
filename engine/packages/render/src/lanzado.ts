// lanzado: a thing thrown by somebody else flies its arc across the world (LAN2). MAX_TIROS small capsule meshes, built the first time one is asked
// and reused; while none is alive they are hidden and `actualizar` returns at once: zero cost when idle (phones stay cool). Rules: lanzado-politica.ts.
import * as THREE from "three/webgpu";
import { MAX_TIROS, duracionDe, puntoDelArco, vale } from "./lanzado-politica.ts";
import type { P3, Tiro } from "./lanzado-politica.ts";

/** LAN3: the world place of `quien`'s right hand into `out`, or false (no such avatar, a capsule body, no bone). */
export type DeMano = (quien: number, out: P3) => boolean;
export type Lanzados = {
  /** A thing leaves at `ahora` (ms; in the future for the wind-up) and flies to its landing spot. Ignored when odd or when MAX_TIROS are already out. */
  poner(t: Tiro, ahora: number): void;
  /** Once per frame. Returns whether anything is alive (the power policy keeps drawing while true). */
  actualizar(ahora: number): boolean;
  /** For checks: flights alive. */
  cuantos(): number;
  /** For checks: where the last flight started and whether that was the hand. */
  salida(): { x: number; y: number; z: number; mano: boolean } | null;
};

type Hoja = { malla: THREE.Mesh<THREE.CapsuleGeometry, THREE.MeshBasicMaterial>; libre: boolean; salio: boolean; desde: number; dur: number; tiro: Tiro };

export function crearLanzados(o: { world: THREE.Object3D; mano?: DeMano }): Lanzados {
  const geo = new THREE.CapsuleGeometry(0.13, 0.24, 2, 8);
  const hojas: Hoja[] = [];
  for (let i = 0; i < MAX_TIROS; i++) {
    const malla = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    malla.visible = false; malla.frustumCulled = false; malla.name = "lanzado"; o.world.add(malla);
    hojas.push({ malla, libre: true, salio: false, desde: 0, dur: 0, tiro: { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0 } });
  }
  // CPH1: a light back-face rim around every flying capsule, so it reads over any ground (teal water too) without changing its colour.
  // One shared material, one extra draw call per live flight; the rim is a child, so it hides, moves and spins with the capsule.
  const borde = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
  for (const h of hojas) { const b = new THREE.Mesh(geo, borde); b.name = "lanzado-borde"; b.scale.setScalar(1.3); b.frustumCulled = false; h.malla.add(b); }
  const p: P3 = { x: 0, y: 0, z: 0 }, m: P3 = { x: 0, y: 0, z: 0 };
  let ultima: { x: number; y: number; z: number; mano: boolean } | null = null;
  return {
    poner(t, ahora) {
      if (!vale(t)) return;
      const h = hojas.find((x) => x.libre); if (!h) return;
      h.libre = false; h.salio = false; h.desde = ahora + (Number.isFinite(t.retrasoMs) ? Math.max(0, t.retrasoMs as number) : 0); h.dur = duracionDe(t.ms); h.tiro = { ...t };
      h.malla.material.color.setHex(t.color ?? 0xffc94a);
    },
    actualizar(ahora) {
      let vivo = false;
      for (const h of hojas) {
        if (h.libre) continue;
        const f = (ahora - h.desde) / h.dur;
        if (f >= 1) { h.libre = true; h.malla.visible = false; continue; }
        vivo = true;
        if (f < 0) continue; // still in the wind-up: the hand holds it (not drawn yet)
        if (!h.salio) { // the release frame: leave from where the thrower's hand is NOW (the clip has moved it since the notice)
          h.salio = true;
          const t = h.tiro, mano = t.quien !== undefined && o.mano ? o.mano(t.quien, m) && [m.x, m.y, m.z].every(Number.isFinite) : false;
          if (mano) { t.x0 = m.x; t.y0 = m.y; t.z0 = m.z; }
          ultima = { x: t.x0, y: t.y0, z: t.z0, mano };
        }
        puntoDelArco(h.tiro, f, p); h.malla.position.set(p.x, p.y, p.z); h.malla.rotation.z = f * 9; h.malla.visible = true;
      }
      return vivo;
    },
    salida: () => ultima,
    cuantos: () => hojas.reduce((n, h) => n + (h.libre ? 0 : 1), 0),
  };
}
