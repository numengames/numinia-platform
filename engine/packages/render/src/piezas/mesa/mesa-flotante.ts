// The round floating table of the darts, shared by the AR game (dardos.ts) and anything else that wants it.
// Geometry and textures are the ones the game always drew; where there is no `document` (Node) a flat colour texture stands in.
import * as THREE from "three/webgpu";
import { DORADO } from "../../paleta.ts";

/** The table's top over the floor (a tall bar table, so you see it as you come in: 01-12), a standing person's eyes over the floor. */
export const ALTO_MESA = 0.92, OJOS_M = 1.6;
/** Where the table goes: this far ahead of you toward the board, and this far to your right (m). */
export const MESA_DELANTE_M = 0.6, MESA_DERECHA_M = 0.15;

/** A canvas texture drawn by `pintar`, or (no document) a 1x1 texture of `plano`. */
function textura(px: number, plano: [number, number, number, number], pintar: (x: CanvasRenderingContext2D) => void): THREE.Texture {
  let t: THREE.Texture;
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas"); c.width = c.height = px;
    const x = c.getContext("2d");
    if (x) { pintar(x); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  }
  t = new THREE.DataTexture(new Uint8Array(plano), 1, 1); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The table (visible by default), its pulsing gold neon ring, and the soft blue pool of light for the floor (hidden; the owner places it). */
export function crearMesaFlotante(): { mesa: THREE.Group; neonMesa: THREE.Mesh; luzSuelo: THREE.Mesh } {
  const mesa = new THREE.Group();
  const neonMesa = new THREE.Mesh(new THREE.TorusGeometry(0.204, 0.004, 6, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  const luzSuelo = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2)); luzSuelo.visible = false;
  const negro = new THREE.MeshBasicMaterial({ color: 0x1a1c20 });
  // the top is wood (28-11): a canvas grain, warm planks with darker lines, drawn once
  const madera = textura(256, [201, 154, 104, 255], (xm) => {
    xm.fillStyle = "#c99a68"; xm.fillRect(0, 0, 256, 256); // a lighter, creamier wood (the darts' cream)
    for (let i = 0; i < 90; i++) { const y = (i * 37) % 256, w = 1 + (i % 3); xm.strokeStyle = i % 4 ? "rgba(90,50,20,0.25)" : "rgba(60,30,10,0.4)"; xm.lineWidth = w; xm.beginPath(); xm.moveTo(0, y); for (let x = 0; x <= 256; x += 16) xm.lineTo(x, y + Math.sin((x + i * 13) / 40) * 4); xm.stroke(); }
    for (const y of [64, 128, 192]) { xm.fillStyle = "rgba(40,20,5,0.55)"; xm.fillRect(0, y - 1, 256, 2); }
  });
  const tapa = new THREE.MeshBasicMaterial({ color: 0xffffff, map: madera });
  mesa.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 40).translate(0, -0.0125, 0), [new THREE.MeshBasicMaterial({ color: 0x2b2f36 }), tapa, new THREE.MeshBasicMaterial({ color: 0x1a1c20 })]));
  mesa.add(new THREE.Mesh(new THREE.CylinderGeometry(0.203, 0.16, 0.02, 40).translate(0, -0.035, 0), negro)); // a graphite underside
  // the house's neon: a thin gold ring on the top's edge and the glowing one around the rim
  const oro = new THREE.Mesh(new THREE.TorusGeometry(0.197, 0.0018, 4, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: DORADO }));
  oro.position.y = 0.0005; mesa.add(oro);
  neonMesa.position.y = -0.0125; mesa.add(neonMesa);
  const t = textura(128, [70, 150, 255, 140], (x) => {
    const g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, "rgba(90,170,255,0.9)"); g.addColorStop(0.35, "rgba(70,150,255,0.55)"); g.addColorStop(0.7, "rgba(60,130,255,0.2)"); g.addColorStop(1, "rgba(60,130,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  });
  const brillo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  brillo.position.y = -0.047; brillo.scale.setScalar(0.6); mesa.add(brillo); // the lamp under the table
  // its light on the floor: a soft blue pool right under the table, and a faint cone
  luzSuelo.material = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 });
  const cono = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.32, 1, 32, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0x4a9cff, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  cono.position.y = -0.047; cono.scale.y = ALTO_MESA - 0.05; mesa.add(cono);
  return { mesa, neonMesa, luzSuelo };
}

/** Puts the table ahead of the eye: `frente` is the level direction you face (normalised; -N in the darts), the table stands
 *  MESA_DELANTE_M ahead (never past the board: `distanciaDiana`) and MESA_DERECHA_M to the right (left for a left-hander),
 *  ALTO_MESA over the floor (OJOS_M under the eye), turned to face you. */
export function colocarMesaFlotante(mesa: THREE.Group, ojo: THREE.Vector3, frente: THREE.Vector3, zurdo = false, distanciaDiana = Infinity): void {
  const derecha = new THREE.Vector3(-frente.z, 0, frente.x); // you face `frente`: your right is frente × up
  const delante = Math.min(MESA_DELANTE_M, Math.max(0.3, distanciaDiana - 0.5));
  const lado = zurdo ? -MESA_DERECHA_M : MESA_DERECHA_M;
  mesa.position.set(ojo.x + frente.x * delante + derecha.x * lado, ojo.y - OJOS_M + ALTO_MESA, ojo.z + frente.z * delante + derecha.z * lado);
  mesa.rotation.set(0, Math.atan2(-frente.x, -frente.z), 0);
}

/** The rim of the table, where two hands take hold of it to carry it: this far from its centre (m), and this close to its top's height (m).
 *  Shared by the darts table and the AR capsule table: the same hands on the same rim carry either of them. */
export const BORDE_MIN_M = 0.13, BORDE_MAX_M = 0.3, BORDE_ALTO_M = 0.12;
type P3 = { x: number; y: number; z: number };
/** Is `p` (a hand's grip or pinch point) on the rim of the table standing at `mesa`? Pure. */
export function enBordeDeMesa(p: P3, mesa: P3): boolean {
  const r = Math.hypot(p.x - mesa.x, p.z - mesa.z);
  return r > BORDE_MIN_M && r < BORDE_MAX_M && Math.abs(p.y - mesa.y) < BORDE_ALTO_M;
}
/** The heading (rad) of the line from hand `a` to hand `b`: turning the hands turns the table. Pure. */
export const giroDeManos = (a: P3, b: P3): number => Math.atan2(b.x - a.x, b.z - a.z);
/**
 * Carrying the table with two hands: where it stands and which way it faces when the hands' midpoint went from `desde.centro` to
 * `ahora.centro` and the line between them turned from `desde.giro` to `ahora.giro`. The table keeps its place in the hands' frame.
 * (`desde.pos`/`desde.yaw`: the table when the carry began.) Pure; the darts and the capsule table share it.
 */
export function mesaLlevada(desde: { pos: P3; yaw: number; centro: P3; giro: number }, ahora: { centro: P3; giro: number }): { x: number; y: number; z: number; yaw: number } {
  const g = ahora.giro - desde.giro, c = Math.cos(g), s = Math.sin(g);
  const rx = desde.pos.x - desde.centro.x, ry = desde.pos.y - desde.centro.y, rz = desde.pos.z - desde.centro.z;
  return { x: rx * c + rz * s + ahora.centro.x, y: ry + ahora.centro.y, z: -rx * s + rz * c + ahora.centro.z, yaw: desde.yaw + g };
}
