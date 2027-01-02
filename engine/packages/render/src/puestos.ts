// puestos (N18): what people WEAR — one of their goods (features/bienes: a .glb by its sha256) in the right hand or on
// the head — drawn on their avatar, for everyone who sees them. The server decides who wears what (state `p:<entity>`);
// this only draws it: on the VRM's bone when the person wears a VRM (avatares.ts), else beside / on top of the capsule.
// Every model is scaled to a size a hand or a head carries (TAMANO_M) whatever its file says, hangs from the hand by its
// top (a lantern by its handle) and sits on the head by its base. One copy per wearer; the file is loaded once.
import * as THREE from "three/webgpu";
import { mochilaInclinada } from "./postura-vuelo.ts";
import { crearRetencion, liberarCopia, liberarModelo, type OpcionesRetencion } from "./modelos-cache.ts";

export type Donde = "mano" | "cabeza" | "espalda";
export type Quien = number | "self";
/** The biggest side of a worn thing (m); a weapon in the hand is a long thing. */
export const TAMANO_M: Record<Donde, number> = { mano: 0.3, cabeza: 0.26, espalda: 0.5 };
/** A `model` that starts with this is not a file: the page draws the shape itself (a backpack of boxes and cylinders, no asset). */
export const FORMA_JETPACK = "forma:jetpack";
/** The backpack, drawn with primitives: a case on the back, two tanks and two nozzles. Origin = the middle of the back, 0.5 m tall; +z of the group is where the wearer faces. Pure geometry, no texture. */
export function mochilaJetpack(): THREE.Group {
  const g = new THREE.Group(); g.name = "jetpack";
  const r = recursosMochila();
  g.add(new THREE.Mesh(r.caja, r.gris));
  const llamas = new THREE.Group(); llamas.name = "llamas"; llamas.visible = false; // the nozzle glow: shown only while the wearer flies (no animation, so no flicker either)
  for (const lado of [-1, 1]) {
    const tanque = new THREE.Mesh(r.tanque, r.rojo); tanque.position.set(lado * 0.1, 0.02, -0.12); g.add(tanque);
    const tobera = new THREE.Mesh(r.tobera, r.gris); tobera.position.set(lado * 0.1, -0.26, -0.12); tobera.rotation.x = Math.PI; g.add(tobera);
    const llama = new THREE.Mesh(r.llama, r.brasa); llama.position.set(lado * 0.1, -0.4, -0.12); llama.rotation.x = Math.PI; llamas.add(llama);
  }
  g.add(llamas);
  return g;
}
/** One set of geometries and materials for every backpack drawn (built on first use, never per wearer; removing a pack disposes nothing). */
let compartidos: { caja: THREE.BufferGeometry; tanque: THREE.BufferGeometry; tobera: THREE.BufferGeometry; llama: THREE.BufferGeometry; gris: THREE.Material; rojo: THREE.Material; brasa: THREE.Material } | null = null;
function recursosMochila() {
  return (compartidos ??= {
    caja: new THREE.BoxGeometry(0.3, 0.4, 0.12), tanque: new THREE.CylinderGeometry(0.07, 0.07, 0.46, 12), tobera: new THREE.ConeGeometry(0.06, 0.1, 12, 1, true), llama: new THREE.ConeGeometry(0.05, 0.28, 10, 1, true),
    gris: new THREE.MeshStandardMaterial({ color: 0x5b6470, metalness: 0.4, roughness: 0.5 }), rojo: new THREE.MeshStandardMaterial({ color: 0xd9482b, roughness: 0.45 }), brasa: new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
  });
}
/** Geometry/material objects shared by all packs (for checks). */
export const recursosMochilaCompartidos = (): object[] => { const r = recursosMochila(); return Object.values(r); };
export const TAMANO_ARMA_M = 0.7;
/** Without a VRM: the capsule's centre is 0.85 m over the feet (index.ts); the hand hangs 0.42 m to the right, 0.95 m up. */
const CAPSULA_CENTRO = 0.85, MANO_LADO = 0.42, MANO_ALTO = 0.95, CABEZA_ALTO = 1.72, SOBRE_CIMA = 0.01, ESPALDA_ATRAS = 0.2, ESPALDA_ALTO = 0.12;

export type AyudasPuestos = {
  world: THREE.Object3D;
  /** A fresh copy of a model by its sha256 (rejects when it cannot be loaded). */
  cargar: (model: string) => Promise<THREE.Object3D>;
  /** The capsule that anchors this person (null = not drawn here: far, gone). */
  cuerpo: (q: Quien) => THREE.Object3D | null;
  /** Is this person's body drawn now (yours hides in first person)? */
  visible: (q: Quien) => boolean;
  /** Where it goes when the person wears a VRM — the right hand's bone, the top of the head — else null. */
  hueso: (q: Quien, donde: Exclude<Donde, "espalda">, out: THREE.Vector3, lado?: "izquierda") => THREE.Vector3 | null;
  /** Where the person faces (three's rotation.y), when known. */
  rumbo: (q: Quien) => number | undefined;
  /** The body's forward tilt (rad) while it flies; a pack on the back tilts with it. */
  inclinacion?: (q: Quien) => number;
  /** The VRM's chest (or spine) in the world, or null while the person wears a capsule: a backpack hangs from it. */
  pecho?: (q: Quien, out: THREE.Vector3) => THREE.Vector3 | null;
  /** Something was taken off: its file may be idle now. */
  quitado?: () => void;
};
/** The worn things' files, each loaded once and freed (modelos-cache.ts) after a margin with nobody wearing it. */
export function crearPlantillasPuestos(cargar: (model: string) => Promise<THREE.Object3D>, enUso: () => ReadonlySet<string>, reloj?: Pick<OpcionesRetencion, "ahora" | "despues">) {
  const pedidas = new Map<string, Promise<THREE.Object3D>>(), listas = new Map<string, THREE.Object3D>();
  const retencion = crearRetencion({ ...reloj, enUso, claves: () => listas.keys(),
    soltar: (c) => { const t = listas.get(c); listas.delete(c); pedidas.delete(c); liberarModelo([t], []); } });
  return {
    revisar: retencion.revisar,
    pedir(model: string): Promise<THREE.Object3D> {
      let t = pedidas.get(model);
      if (!t) {
        t = cargar(model); pedidas.set(model, t);
        t.then((raiz) => { listas.set(model, raiz); retencion.revisar(); }, () => pedidas.delete(model));
      }
      return t;
    },
  };
}
/** How far behind the chest bone the pack's middle sits (m): the torso's half depth plus the case's. */
export const ATRAS_PECHO_M = 0.16;
const _e = new THREE.Euler(), _d = new THREE.Vector3();

/** `arma`: the inventory's weapon (t_31e1f7ea), a second slot per person next to the good they wear; it hangs from the hand like a good but is longer. */
type Puesto = { q: Quien; arma: boolean; izq: boolean; model: string; donde: Donde; nombre: string; grupo: THREE.Group; cargado: boolean; fallo: boolean; copia?: THREE.Object3D };
/** `izq`: COG1, the left hand's own slot (a second thing carried at once); the right hand is the unmarked one. */
const clave = (q: Quien, arma: boolean, izq = false): string => `${q}${arma ? "#arma" : ""}${izq ? "#izq" : ""}`;

/** Wrap a loaded copy so that its anchor (top centre for a hand, bottom centre for a head) is at the origin and its
 * biggest side measures TAMANO_M[donde]. */
export function ajustar(copia: THREE.Object3D, donde: Donde, arma = false): THREE.Group {
  const g = new THREE.Group();
  copia.removeFromParent(); copia.scale.set(1, 1, 1); copia.position.set(0, 0, 0); // re-fitting a copy already worn elsewhere
  g.add(copia);
  copia.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(copia), tam = caja.getSize(new THREE.Vector3()), centro = caja.getCenter(new THREE.Vector3());
  const lado = Math.max(tam.x, tam.y, tam.z) || 1, k = (arma ? TAMANO_ARMA_M : TAMANO_M[donde]) / lado;
  copia.scale.multiplyScalar(k);
  copia.position.set(-centro.x * k, -(donde === "mano" ? caja.max.y : caja.min.y) * k, -centro.z * k);
  copia.traverse((o) => { o.frustumCulled = true; });
  return g;
}

export function crearPuestos(h: AyudasPuestos) {
  const puestos = new Map<string, Puesto>();
  const v = new THREE.Vector3();
  const quitar = (q: Quien, arma = false, izq = false) => { const k = clave(q, arma, izq), p = puestos.get(k); if (p) { p.grupo.parent?.remove(p.grupo); if (p.copia) liberarCopia(p.copia); puestos.delete(k); h.quitado?.(); } };
  return {
    /** The model files somebody wears now. */
    modelos(): Set<string> { return new Set([...puestos.values()].map((p) => p.model)); },
    /** Put a model in this person's hand or on their head (`null` takes it off). Same model and place = nothing to do. */
    poner(q: Quien, p: { model: string; donde: Donde; nombre?: string } | null, ranura?: "arma" | "izquierda"): void {
      const arma = ranura === "arma", izq = ranura === "izquierda", ya = puestos.get(clave(q, arma, izq));
      if (!p) { quitar(q, arma, izq); return; }
      if (ya && ya.model === p.model && ya.donde === p.donde) return;
      if (ya && ya.model === p.model && ya.copia) { // same thing, another place: re-fit the copy already here (no reload)
        ya.grupo.clear(); ya.grupo.add(ajustar(ya.copia, p.donde, arma)); ya.donde = p.donde; return;
      }
      quitar(q, arma, izq);
      const grupo = new THREE.Group(); grupo.name = `puesto:${clave(q, arma, izq)}`; grupo.visible = false;
      const nuevo: Puesto = { q, arma, izq, model: p.model, donde: p.donde, nombre: p.nombre ?? "", grupo, cargado: false, fallo: false };
      puestos.set(clave(q, arma, izq), nuevo); h.world.add(grupo);
      if (p.model === FORMA_JETPACK) { grupo.add(mochilaJetpack()); nuevo.cargado = true; return; } // drawn here, nothing to load
      h.cargar(p.model).then((copia) => {
        if (puestos.get(clave(q, arma, izq)) !== nuevo) return; // taken off (or changed) while it loaded
        nuevo.copia = copia; grupo.add(ajustar(copia, nuevo.donde, arma)); nuevo.cargado = true;
      }, (e) => { nuevo.fallo = true; console.warn(`[puestos] no se pudo cargar ${p.model}: ${(e as Error)?.message ?? e}`); });
    },
    /** Every frame, after the avatars moved: follow each wearer's hand or head. */
    actualizar(): void {
      const armados = new Set<Quien>(); // who holds a weapon (drawn): their good in the hand waits, so the two never overlap in one hand
      for (const p of puestos.values()) if (p.arma && p.cargado) armados.add(p.q);
      for (const p of puestos.values()) {
        const q = p.q, c = p.cargado ? h.cuerpo(q) : null;
        if (!p.arma && !p.izq && p.donde === "mano" && armados.has(q)) { p.grupo.visible = false; continue; }
        if (!c || !h.visible(q)) { p.grupo.visible = false; continue; }
        const rumbo = h.rumbo(q) ?? 0;
        if (p.donde === "espalda") { // on the back: behind the capsule's centre (the VRM's own skeleton is not needed), turning with the wearer
          const inc = h.inclinacion?.(q) ?? 0;
          const llamas = p.grupo.getObjectByName("llamas"); if (llamas) llamas.visible = inc !== 0; // glow only while flying (the pose is on)
          const pecho = h.pecho?.(q, v);
          if (pecho) { // a VRM: hung from the chest bone, which already carries the body's tilt; the pack turns with the wearer
            _e.set(inc, rumbo, 0, "YXZ"); _d.set(0, 0, -ATRAS_PECHO_M).applyEuler(_e);
            p.grupo.position.copy(pecho).add(_d); p.grupo.rotation.copy(_e); p.grupo.visible = true; continue;
          }
          if (inc) { const d = mochilaInclinada(inc, rumbo); p.grupo.position.set(c.position.x + d.x, c.position.y + d.y, c.position.z + d.z); p.grupo.rotation.set(inc, rumbo, 0, "YXZ"); p.grupo.visible = true; continue; }
          p.grupo.position.set(c.position.x - Math.sin(rumbo) * ESPALDA_ATRAS, c.position.y + ESPALDA_ALTO, c.position.z - Math.cos(rumbo) * ESPALDA_ATRAS);
          p.grupo.rotation.set(0, rumbo, 0); p.grupo.visible = true; continue;
        }
        const hueso = h.hueso(q, p.donde as Exclude<Donde, "espalda">, v, p.izq ? "izquierda" : undefined);
        if (hueso) p.grupo.position.copy(hueso).add(v.set(0, p.donde === "cabeza" ? SOBRE_CIMA : -0.02, 0));
        else {
          const pies = c.position.y - CAPSULA_CENTRO;
          if (p.donde === "cabeza") p.grupo.position.set(c.position.x, pies + CABEZA_ALTO, c.position.z);
          else { const lado = p.izq ? -MANO_LADO : MANO_LADO; p.grupo.position.set(c.position.x - Math.cos(rumbo) * lado, pies + MANO_ALTO, c.position.z + Math.sin(rumbo) * lado); } // the right hand of someone facing `rumbo` (the left one: the other side)
        }
        p.grupo.rotation.set(0, rumbo, 0);
        p.grupo.visible = true;
      }
    },
    /** For checks: who wears what, whether its model loaded and whether it is drawn this frame. */
    estado(): Record<string, { model: string; donde: Donde; cargado: boolean; fallo: boolean; dibujado: boolean; y: number }> {
      return Object.fromEntries([...puestos].map(([q, p]) => [String(q), { model: p.model, donde: p.donde, cargado: p.cargado, fallo: p.fallo, dibujado: p.grupo.visible, y: Math.round(p.grupo.position.y * 100) / 100 }]));
    },
  };
}
