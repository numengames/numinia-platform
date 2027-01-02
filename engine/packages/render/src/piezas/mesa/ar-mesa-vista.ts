// AR3: the table in front of the player that shows the capsule types on offer (only those available: pond, dartboard and world).
// Each type is a small piece (origin at its centre, radius ≈ 5 cm) standing on its own solid base on a solid table top, so a
// hand can reach it and nothing floats. No text here (see ar-mesa-ayuda.ts). World coordinates in metres.
//   - `colocar(cam)` puts the table ONCE, on the horizontal gaze line (never behind: looking straight down or up falls back to
//     the way the head's up axis points), top at a comfortable height under the eyes; the pieces start on their bases.
//     Later calls do nothing, so a piece the integrator moved stays moved; `reiniciar()` allows placing again.
//   - The root stays at the world origin: the table, the bases and the pieces live in world coordinates, so the integrator can move
//     a piece by setting its position directly (it is a direct child of `root`).
//   - No type available → `root.visible = false`, no table, no pieces.
import * as THREE from "three/webgpu";
import { crearMesaFlotante, colocarMesaFlotante, ALTO_MESA } from "./mesa-flotante.ts";

// Carrying: `mover` puts the whole table (top, bases, capsules still on it) at a new place and heading in one go.

export type TipoMesa = "estanque" | "diana" | "canasta" | "mundo";
export const RADIO_PIEZA = 0.05;

const BASE_ALTO = 0.02;
const ORDEN: readonly TipoMesa[] = ["estanque", "diana", "canasta", "mundo"];

export type MesaVista = {
  root: THREE.Group;
  colocar(cam: THREE.Camera): void;
  /** Allow `colocar` to place again (a new entry to the table). */
  reiniciar(): void;
  piezas: Map<TipoMesa, THREE.Object3D>;
  /** Where the table's top stands (world metres) and the way it faces (rad about the vertical), or null before it is placed. */
  pose(): { pos: THREE.Vector3; yaw: number } | null;
  /** Carry the table (the capsules resting on it come along, each in its own place on the top) to `pos`, facing `yaw`. Capsules not on it are not touched. */
  mover(pos: { x: number; y: number; z: number }, yaw: number, lista?: Iterable<TipoMesa>): void;
  fin(): void;
};

const mat = (color: number, rugoso = 0.7) => new THREE.MeshStandardMaterial({ color, roughness: rugoso, metalness: 0 });

/** Pond: a flat blue disc with a lighter ring and a little wave, lying on its base. */
function iconoEstanque(): THREE.Group {
  const g = new THREE.Group();
  const agua = new THREE.Mesh(new THREE.CylinderGeometry(RADIO_PIEZA, RADIO_PIEZA, 0.016, 24), mat(0x2f7fd0, 0.2));
  const borde = new THREE.Mesh(new THREE.TorusGeometry(RADIO_PIEZA, 0.007, 8, 24), mat(0xd9c9a0));
  borde.rotation.x = Math.PI / 2; borde.position.y = 0.006;
  const onda = new THREE.Mesh(new THREE.TorusGeometry(RADIO_PIEZA * 0.45, 0.004, 6, 20), mat(0xbfe3ff, 0.3));
  onda.rotation.x = Math.PI / 2; onda.position.y = 0.009;
  g.add(agua, borde, onda);
  return g;
}

/** Dartboard: upright concentric rings (red / white / red) facing +z of the piece, the bull's eye in front. */
function iconoDiana(): THREE.Group {
  const g = new THREE.Group();
  const anillos: [number, number, number][] = [[RADIO_PIEZA, 0xc62828, 0], [RADIO_PIEZA * 0.7, 0xf5f5f5, 0.004], [RADIO_PIEZA * 0.4, 0xc62828, 0.008], [RADIO_PIEZA * 0.15, 0xfdd835, 0.012]];
  for (const [r, c, z] of anillos) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.006, 24), mat(c));
    m.rotation.x = Math.PI / 2; m.position.z = z; // the cylinder's axis becomes z: its flat face looks at +z
    g.add(m);
  }
  return g;
}

/** World: a little globe (blue sea, two green lands) with a thin tilted ring, so it reads as «a world» from the side too. */
function iconoMundo(): THREE.Group {
  const g = new THREE.Group();
  const r = RADIO_PIEZA * 0.85;
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat(0x1e6fb8, 0.35)));
  for (const [x, y, z, s] of [[0.35, 0.3, 0.88, 0.5], [-0.55, -0.2, 0.8, 0.4]] as const) {
    const t = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 10, 8), mat(0x4caf50, 0.8));
    t.position.set(x * r, y * r, z * r); t.scale.set(1, 0.8, s);
    g.add(t);
  }
  const anillo = new THREE.Mesh(new THREE.TorusGeometry(RADIO_PIEZA, 0.003, 6, 28), mat(0xf5e6a8, 0.4));
  anillo.rotation.x = Math.PI / 2.4;
  g.add(anillo);
  return g;
}

/** Canasta (basketball arcade): an orange hoop with a small backboard, tilted to face forward. */
function iconoCanasta(): THREE.Group {
  const g = new THREE.Group();
  // Backboard: a small white rectangle
  const tablero = new THREE.Mesh(new THREE.BoxGeometry(RADIO_PIEZA * 1.6, RADIO_PIEZA * 1.1, 0.004), mat(0xf5f5f5, 0.6));
  tablero.position.set(0, RADIO_PIEZA * 0.3, -0.004);
  g.add(tablero);
  // Hoop: an orange torus
  const aro = new THREE.Mesh(new THREE.TorusGeometry(RADIO_PIEZA * 0.5, 0.004, 8, 20), mat(0xff6600, 0.4));
  aro.rotation.x = Math.PI / 2;
  aro.position.set(0, -RADIO_PIEZA * 0.1, RADIO_PIEZA * 0.4);
  g.add(aro);
  // A tiny ball beside the hoop
  const bola = new THREE.Mesh(new THREE.SphereGeometry(RADIO_PIEZA * 0.25, 12, 8), mat(0xf57c00, 0.5));
  bola.position.set(RADIO_PIEZA * 0.6, -RADIO_PIEZA * 0.1, RADIO_PIEZA * 0.3);
  g.add(bola);
  return g;
}

/** The pill around every icon: a translucent capsule lying across the piece (x), so a capsule reads as a capsule and not a bare disc. */
const COLOR_PILDORA: Record<TipoMesa, number> = { estanque: 0x7ec8ff, diana: 0xff9a9a, canasta: 0xffcc80, mundo: 0x9be39b };
function pildora(t: TipoMesa): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(RADIO_PIEZA * 1.1, RADIO_PIEZA * 0.5, 6, 16),
    new THREE.MeshStandardMaterial({ color: COLOR_PILDORA[t], roughness: 0.2, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false }));
  m.rotation.z = Math.PI / 2; // lies along x; total length ≈ 0.135 m, thickness ≈ 0.11 m
  m.name = "pildora";
  return m;
}

const ICONO: Record<TipoMesa, () => THREE.Group> = { estanque: iconoEstanque, diana: iconoDiana, canasta: iconoCanasta, mundo: iconoMundo };

export function crearMesaVista(tipos: readonly TipoMesa[]): MesaVista {
  const root = new THREE.Group();
  root.name = "ar-mesa-vista";
  const piezas = new Map<TipoMesa, THREE.Object3D>();
  const hay = ORDEN.filter((t) => tipos.includes(t)); // fixed order: the same layout for the same set
  const flotante = hay.length ? crearMesaFlotante() : null;
  const soporte = flotante?.mesa ?? new THREE.Group();
  const bases: THREE.Object3D[] = [];
  if (!flotante) root.visible = false;
  else {
    flotante.luzSuelo.position.y = -ALTO_MESA;
    flotante.luzSuelo.visible = true;
    soporte.add(flotante.luzSuelo);
    for (const t of hay) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(RADIO_PIEZA * 1.25, RADIO_PIEZA * 1.35, BASE_ALTO, 20), mat(0x3b3b44, 0.8));
      base.position.y = BASE_ALTO / 2;
      soporte.add(base); bases.push(base);
      const pieza = new THREE.Group();
      pieza.name = `pieza-${t}`;
      pieza.add(ICONO[t](), pildora(t));
      piezas.set(t, pieza);
      root.add(pieza);
    }
    root.add(soporte);
  }
  let puesta = false, vivo = true;
  const locales = new Map<TipoMesa, THREE.Vector3>(); // where each capsule rests, in the table's own frame
  const f = new THREE.Vector3(), u = new THREE.Vector3(), ojos = new THREE.Vector3(), q = new THREE.Quaternion();

  function colocar(cam: THREE.Camera): void {
    if (!vivo || puesta || !hay.length) return;
    cam.updateWorldMatrix(true, false);
    cam.getWorldPosition(ojos); cam.getWorldQuaternion(q);
    f.set(0, 0, -1).applyQuaternion(q);
    const mira = f.y;
    f.y = 0;
    if (f.length() < 0.3) { // looking nearly straight down/up: the head's up axis points forward (down) or backward (up)
      u.set(0, 1, 0).applyQuaternion(q); u.y = 0;
      f.copy(u).multiplyScalar(mira < 0 ? 1 : -1);
    }
    if (!(f.length() > 1e-4)) f.set(0, 0, -1);
    f.normalize();
    colocarMesaFlotante(soporte, ojos, f);
    // Two near the player, one behind, so the shells fit inside the round rim.
    hay.forEach((t, i) => {
      const x = ((hay.length - 1) / 2 - i) * (hay.length === 3 ? 0.098 : 0.18);
      const z = hay.length === 3 ? (i === 1 ? -0.104 : 0.055) : 0;
      const p = piezas.get(t)!;
      p.position.set(x, BASE_ALTO + RADIO_PIEZA, z).applyQuaternion(soporte.quaternion).add(soporte.position);
      p.quaternion.copy(soporte.quaternion);
      bases[i].position.set(x, BASE_ALTO / 2, z);
      locales.set(t, new THREE.Vector3(x, BASE_ALTO + RADIO_PIEZA, z));
    });
    soporte.updateMatrixWorld(true);
    puesta = true;
  }

  function mover(pos: { x: number; y: number; z: number }, yaw: number, lista?: Iterable<TipoMesa>): void {
    if (!vivo || !puesta) return;
    soporte.position.set(pos.x, pos.y, pos.z); soporte.rotation.set(0, yaw, 0);
    soporte.updateMatrixWorld(true);
    for (const t of lista ?? piezas.keys()) {
      const p = piezas.get(t), l = locales.get(t);
      if (!p || !l) continue;
      p.position.copy(l).applyQuaternion(soporte.quaternion).add(soporte.position);
      p.quaternion.copy(soporte.quaternion);
    }
  }
  const pose = () => (puesta && vivo ? { pos: soporte.position.clone(), yaw: soporte.rotation.y } : null);

  function fin(): void {
    if (!vivo) return;
    vivo = false;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
        (mt as THREE.MeshBasicMaterial).map?.dispose();
        mt.dispose();
      }
    });
    root.clear(); soporte.clear();
    piezas.clear(); locales.clear(); bases.length = 0;
  }

  return { root, colocar, reiniciar: () => { puesta = false; }, piezas, pose, mover, fin };
}
