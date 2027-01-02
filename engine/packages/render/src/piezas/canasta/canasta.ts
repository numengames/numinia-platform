// canasta — the hoops in the world and the hoop on your wall (AR), all from simple geometry: a backboard, a ring, a post and a ball.
// A separate chunk: a page loads it with the first hoop. It only draws; where a ball lands comes from the server.
import * as THREE from "three/webgpu";
import type { JuegoAR, RayoAR } from "../../ar.ts";
import { potenciaDe } from "../dardos/dardos-medidas.ts"; // the same filling-and-emptying power bar as the darts
import { ACCION, LETRA_CSS } from "../../paleta.ts";
import { hoja } from "../letrero-juego.ts";

/** Sizes (m): the ones features/canasta/oleada.ts judges with (test/canasta-servidor.test.ts checks they agree). */
export const ARO_R = 0.21, ARO_Y = 2.2, ARO_Z = 0.27, BOLA_R = 0.09;
const TABLERO_W = 1.1, TABLERO_H = 0.77, TABLERO_Y = 1.95, VUELO_S = 0.9, CAIDA_S = 0.45;

export type Sitio3D = { id: string; x: number; y: number; z: number; rumbo: number };
/** How a ball ends, as the server said: metres right of the centre, metres beyond it, and whether it went in. */
export type Bola3D = { sitio: string; dx: number; dy: number; canasta: boolean };

/** Plain unlit parts as ONE mesh (one draw call), each with its colour in the vertices. */
function enUna(partes: THREE.Mesh[]): THREE.Mesh {
  const pos: number[] = [], col: number[] = [];
  for (const p of partes) {
    p.updateMatrix();
    const g = p.geometry.toNonIndexed().applyMatrix4(p.matrix), c = (p.material as THREE.MeshBasicMaterial).color;
    for (const v of g.attributes.position.array) pos.push(v);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    g.dispose(); p.geometry.dispose(); (p.material as THREE.Material).dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
}
function caja(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}
/** Backboard and ring (and whatever `mas` adds), in one mesh. Local space: the wall (or post) at z = 0, +z towards the player, y = 0 at the ring's height. */
function tablero(...mas: THREE.Mesh[]): THREE.Group {
  const g = new THREE.Group(), y = TABLERO_Y - ARO_Y + TABLERO_H / 2;
  const partes = [caja(TABLERO_W, TABLERO_H, 0.04, 0xf4f6f8, 0, y, 0.02)];
  partes.push(caja(0.45, 0.03, 0.01, 0xe8654a, 0, 0.32, 0.045), caja(0.45, 0.03, 0.01, 0xe8654a, 0, 0.03, 0.045), caja(0.03, 0.3, 0.01, 0xe8654a, -0.21, 0.17, 0.045), caja(0.03, 0.3, 0.01, 0xe8654a, 0.21, 0.17, 0.045));
  const aro = new THREE.Mesh(new THREE.TorusGeometry(ARO_R, 0.015, 8, 32), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
  aro.rotation.x = Math.PI / 2; aro.position.z = ARO_Z;
  partes.push(aro, caja(0.1, 0.03, ARO_Z - ARO_R, 0xff7a1a, 0, 0, (ARO_Z - ARO_R) / 2), ...mas);
  g.add(enUna(partes));
  return g;
}
const nuevaBola = (): THREE.Mesh => new THREE.Mesh(new THREE.SphereGeometry(BOLA_R, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd9641e }));

/** The balls in flight in `padre` (whose space is a hoop's: see `tablero`). `desde` = where the ball leaves the hand. */
function vuelos(padre: THREE.Object3D) {
  const bola = nuevaBola(); bola.visible = false; padre.add(bola);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let t = 0, dentro = false;
  return {
    bola,
    lanzar(desde: THREE.Vector3, r: Bola3D): void { a.copy(desde); b.set(r.dx, 0, Math.max(0.05 + BOLA_R, ARO_Z - r.dy)); dentro = r.canasta; t = 0; bola.visible = true; bola.position.copy(a); },
    actualizar(dt: number): void {
      if (!bola.visible) return;
      t += dt;
      const k = Math.min(1, t / VUELO_S);
      if (t <= VUELO_S) { bola.position.lerpVectors(a, b, k); bola.position.y += Math.sin(k * Math.PI) * 0.7; return; }
      const c = (t - VUELO_S) / CAIDA_S; // through the net, or off the rim and away
      bola.position.set(b.x * (dentro ? 1 : 1 + c), b.y - c * c * 1.2, b.z + (dentro ? 0 : c * 0.6));
      if (c >= 1) bola.visible = false;
    },
  };
}

/** The world's hoops. */
export function crearCanastas3D(h: { world: THREE.Object3D }) {
  const hechas = new Map<string, { g: THREE.Group; aro: THREE.Group; v: ReturnType<typeof vuelos>; s: Sitio3D & { radio: number } }>();
  return {
    sitios(lista: (Sitio3D & { radio: number })[]): void {
      const vistas = new Set<string>();
      for (const s of lista) {
        vistas.add(s.id);
        let c = hechas.get(s.id);
        if (!c) {
          const g = new THREE.Group(), aro = tablero(caja(0.1, ARO_Y, 0.1, 0x5a636e, 0, -ARO_Y / 2, -0.06) /* the post */);
          g.name = `canasta-${s.id}`; aro.position.y = ARO_Y;
          g.add(aro); h.world.add(g);
          c = { g, aro, v: vuelos(aro), s }; hechas.set(s.id, c);
        }
        c.s = s; c.g.position.set(s.x, s.y ?? 0, s.z); c.g.rotation.y = (s.rumbo * Math.PI) / 180;
      }
      for (const [id, c] of hechas) if (!vistas.has(id)) { c.g.removeFromParent(); hechas.delete(id); }
    },
    /** A ball leaves from the throwing line. */
    bola(r: Bola3D): void { const c = hechas.get(r.sitio); c?.v.lanzar(new THREE.Vector3(0, 1.5 - ARO_Y, c.s.radio), r); },
    actualizar(dt: number): void { for (const c of hechas.values()) c.v.actualizar(dt); },
    contar: () => ({ canastas: hechas.size, volando: [...hechas.values()].filter((c) => c.v.bola.visible).length }),
  };
}

export type CanastaAR = JuegoAR & { bola(r: Bola3D): void; rotulo(texto: string): void };
/**
 * The hoop on your wall, at its real size, already hung where the table's ray `hit` a wall (its height is the one you chose).
 * Press (ray, hand or screen) to fill the power bar, let go to throw; where you point across the board is the sideways aim.
 */
export function crearCanastaAR(o: { hit: THREE.Matrix4; cam: THREE.Camera; alLanzar: (fuerza: number, giro: number) => void; alFin?: () => void }): CanastaAR {
  const root = new THREE.Group(), pared = new THREE.Group();
  const n = new THREE.Vector3(0, 1, 0).transformDirection(o.hit).setY(0).normalize(); // the wall's normal, kept upright
  const donde = new THREE.Vector3().setFromMatrixPosition(o.hit);
  if (n.dot(o.cam.getWorldPosition(new THREE.Vector3()).sub(donde)) < 0) n.negate(); // it faces the thrower
  pared.position.copy(donde); pared.rotation.y = Math.atan2(n.x, n.z);
  const aro = tablero(); pared.add(aro); root.add(pared);
  const v = vuelos(pared);
  const lienzo = document.createElement("canvas"); lienzo.width = 512; lienzo.height = 96;
  const tex = new THREE.CanvasTexture(lienzo);
  const cartel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.21), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  cartel.position.set(0, TABLERO_Y - ARO_Y + TABLERO_H + 0.14, 0.05); pared.add(cartel);
  const fuerza = caja(0.05, 0.5, 0.02, ACCION, TABLERO_W / 2 + 0.08, 0.2, 0.04); fuerza.visible = false;
  const ideal = caja(0.09, 0.015, 0.02, ACCION, TABLERO_W / 2 + 0.08, -0.05 + 0.5 * 0.65, 0.05);
  pared.add(fuerza, ideal);
  let cargando = -1, t = 0, texto = "";
  const giroDe = (r: RayoAR | null): number => {
    if (!r) return 0;
    const inv = pared.matrixWorld.clone().invert(), p = r.origen.clone().applyMatrix4(inv), d = r.dir.clone().transformDirection(inv);
    if (Math.abs(d.z) < 1e-3) return 0;
    const x = p.x - (d.x * p.z) / d.z; // where the ray crosses the wall
    return Math.max(-0.5, Math.min(0.5, x / (ARO_R * 2)));
  };
  return {
    root,
    superficie() {},
    pulsar() { if (cargando < 0) cargando = t; },
    soltar(rayo) {
      if (cargando < 0) return;
      const f = potenciaDe(t - cargando); cargando = -1; fuerza.visible = false;
      pared.updateMatrixWorld(true);
      o.alLanzar(f, giroDe(rayo));
    },
    update(dt) {
      t += dt; v.actualizar(dt);
      if (cargando >= 0) { const f = Math.max(0.02, potenciaDe(t - cargando)); fuerza.visible = true; fuerza.scale.y = f; fuerza.position.y = -0.05 + 0.25 * f; }
    },
    bola(r) { v.lanzar(new THREE.Vector3(0, -0.6, 2), r); },
    rotulo(s) {
      if (s === texto) return;
      texto = s;
      const c = lienzo.getContext("2d")!; c.clearRect(0, 0, 512, 96); hoja(c, 0, 0, 512, 96, 14, 4, "gafas");
      c.fillStyle = LETRA_CSS; c.font = "700 40px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, 256, 48, 480);
      tex.needsUpdate = true;
    },
    fin() { o.alFin?.(); },
  };
}
