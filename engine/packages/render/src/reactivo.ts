// reactive surroundings (mov114): flat rings left by nearby players on water and on the glowing floor paths. A chunk of its
// own, fetched after the first draw and never on tier D. One instanced draw call while a ring is alive, none otherwise: the
// mesh can warm when the first surface arrives, the surface is asked once per step walked, and nothing is written at rest. Picture only:
// the simulation never hears of it. Vegetation answers in naturaleza/estela-hierba.ts.
import * as THREE from "three/webgpu";
import { smoothstep, uv } from "three/tsl";
import type { Nivel } from "./calidad.ts";

import { TOPE_ONDAS, PASO_ONDA_M, SALTO_M, type Feet } from "./reactivo-pasos.ts";
export { TOPE_ONDAS, PASO_ONDA_M, SALTO_M };
/** Life (s), radius (m) at birth and at death, strength. */
export const ONDA = {
  agua: { vida: 1.2, r0: 0.25, r1: 1.2, fuerza: 0.45 },
  energia: { vida: 0.7, r0: 0.2, r1: 0.7, fuerza: 0.8 },
} as const;
export const COLOR_ONDA_AGUA = 0x9fd8e8;

export type HReactivo = {
  padre: THREE.Object3D; nivel: () => Nivel; quieto: () => boolean;
  /** Optional off-frame link once the lazy loader has found a reactive surface. */
  warm?: (mesh: THREE.Mesh) => void;
  /** The local player's feet, or null. */
  yo: () => { x: number; z: number; y?: number } | null;
  /** Surface of the simulation's water at the sampled column, when the world has swimming. */
  sim?: (x: number, z: number) => number | undefined;
  /** The nature's pond (cargador.ts), or null. */
  naturaleza: { readonly estanque: { x: number; z: number; radio: number; nivel: number } | null };
  /** The water elements (elementos-vista.ts). */
  elementos: { aguaEn(x: number, z: number, y: number): number | undefined };
  /** The glowing floor paths (caminos.ts): their colour when (x, z) is on one, else null. */
  caminos: { sobre(x: number, z: number): number | null };
};
type Onda = { x: number; y: number; z: number; edad: number; color: number; tipo: keyof typeof ONDA };

export function crearReactivo(h: HReactivo) {
  const vivas: Onda[] = [], libres: Onda[] = [];
  let malla: THREE.InstancedMesh | null = null, tope = 0, ax = NaN, az = NaN;
  const m = new THREE.Matrix4(), c = new THREE.Color();

  /** Surface height of the water the feet are in or on, or undefined. */
  function aguaEnPies(x: number, z: number, y: number): number | undefined {
    const s = h.sim?.(x, z);
    if (s !== undefined && y <= s + 0.15) return s;
    const e = h.naturaleza.estanque;
    if (e && y <= e.nivel + 0.15 && Math.hypot(x - e.x, z - e.z) <= e.radio) return e.nivel;
    return h.elementos.aguaEn(x, z, y);
  }
  function quitar(): void {
    if (!malla) return;
    h.padre.remove(malla); malla.geometry.dispose(); (malla.material as THREE.Material).dispose(); malla.dispose(); malla = null;
  }
  function apagar(): void {
    while (vivas.length) libres.push(vivas.pop()!);
    ax = NaN;
    if (malla) { malla.count = 0; malla.visible = false; }
  }
  function crear(n: number): THREE.InstancedMesh {
    const geo = new THREE.RingGeometry(0.82, 1, 20).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending });
    const d = uv().sub(0.5).length().mul(2); // 1 at the ring's outer edge
    mat.opacityNode = smoothstep(0.82, 0.9, d).mul(smoothstep(0.92, 1, d).oneMinus()); // soft edges
    const o = new THREE.InstancedMesh(geo, mat, n);
    o.name = "reactivo"; o.frustumCulled = false; o.renderOrder = 3; o.raycast = () => {}; o.userData.sinSombra = true;
    o.setColorAt(0, c);
    h.padre.add(o);
    return o;
  }
  function emitir(tipo: keyof typeof ONDA, x: number, y: number, z: number, color: number): void {
    const o = vivas.length >= tope ? vivas.shift()! : libres.pop() ?? ({} as Onda);
    o.tipo = tipo; o.x = x; o.y = y; o.z = z; o.color = color; o.edad = 0;
    vivas.push(o);
    malla ??= crear(tope);
  }

  function step({ x, z, y = 0 }: Feet): void {
    const surface = aguaEnPies(x, z, y);
    if (surface !== undefined) emitir("agua", x, surface + 0.03, z, COLOR_ONDA_AGUA);
    else if (Math.abs(y) < 0.5) {
      const color = h.caminos.sobre(x, z);
      if (color !== null) emitir("energia", x, y + 0.08, z, color);
    }
  }

  return {
    actualizar(dt: number, steps?: readonly Feet[]): void {
      const n = TOPE_ONDAS[h.nivel()];
      if (n !== tope) { apagar(); quitar(); tope = n; } // the tier changed (VR in or out)
      if (!tope || h.quieto()) { if (vivas.length || !Number.isNaN(ax)) apagar(); return; }
      if (!malla && h.warm) {
        const mesh = malla = crear(tope);
        mesh.visible = false;
        queueMicrotask(() => { if (mesh === malla && !mesh.visible) h.warm?.(mesh); });
      }
      for (let i = vivas.length - 1; i >= 0; i--) if ((vivas[i].edad += dt) >= ONDA[vivas[i].tipo].vida) libres.push(...vivas.splice(i, 1));
      const yo = h.yo();
      if (!yo) ax = NaN;
      if (yo && steps) for (const feet of steps) step(feet);
      if (yo && (yo.x !== ax || yo.z !== az)) {
        const dx = yo.x - ax, dz = yo.z - az, d2 = dx * dx + dz * dz;
        if (!(d2 < SALTO_M * SALTO_M)) { ax = yo.x; az = yo.z; } // first frame or teleport
        else if (d2 >= PASO_ONDA_M * PASO_ONDA_M) {
          ax = yo.x; az = yo.z;
          step(yo);
        }
      }
      if (!malla || (!vivas.length && !malla.visible)) return;
      for (let i = 0; i < vivas.length; i++) {
        const o = vivas[i], p = ONDA[o.tipo], t = o.edad / p.vida, r = p.r0 + (p.r1 - p.r0) * t;
        m.makeScale(r, 1, r).setPosition(o.x, o.y, o.z);
        malla.setMatrixAt(i, m);
        malla.setColorAt(i, c.setHex(o.color).multiplyScalar(p.fuerza * (1 - t) * (1 - t))); // additive: black = gone
      }
      malla.count = vivas.length; malla.visible = vivas.length > 0;
      malla.instanceMatrix.needsUpdate = true; malla.instanceColor!.needsUpdate = true;
    },
    /** Keep drawing frames while a ring is alive. */
    ocupado: (): boolean => vivas.length > 0,
    estado: () => ({ vivas: vivas.length, dibujos: malla?.visible ? 1 : 0, tope }),
    dispose(): void { apagar(); quitar(); },
  };
}
export type Reactivo = ReturnType<typeof crearReactivo>;
