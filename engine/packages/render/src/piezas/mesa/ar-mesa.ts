// AR7 — the table's conductor. One JuegoAR that wires the table (ar-mesa-vista), its help panel (ar-mesa-ayuda), the physical grab
// (ar-mesa-manos), the flight and its first impact (ar-mesa-vuelo) and the planes (ar-planos). It never starts a session and never
// touches ar-sesion-mesa.ts: the integrator hands `abrir` (what to do once a spot is good) and puts this inside the session container.
//   · Two ways to a spot: THROW (grab a capsule with a hand or controller, let go fast: the arc is drawn, its first impact on a bounded
//     plane is the spot) and PLACE without throwing (`elegir` a capsule, by ray/touch or from code, then `confirmar` the spot).
//   · A spot opens only if the surface is right (pond: a floor, normal up, a 1.6 m disc fits; dartboard: a wall) and, with no
//     plane data to check against, only the surface the hit-test gave is trusted. Otherwise a short hint and the capsule goes back.
//   · No hit-test: the spot is previewed by hand (ray/touch moves it) and needs an explicit `confirmar`.
//   · A physical grab and a ray press (selectstart) arrive together on a headset: the press is dropped while grabbed and 0.5 s after.
//   · After `abrir` answers (yes or no) the table is as it was: nothing destroyed, ready to come back to.
// Root sits at the identity (reference-space coordinates, metres). The hit's y axis is the surface normal.
import * as THREE from "three/webgpu";
import { ACCION, CONTORNO, LETRA, PAPEL_GAFAS, PELIGRO } from "../../paleta.ts";
import type { JuegoAR, ManoAR, RayoAR } from "../../ar.ts";
import { impactoSobre, type PlanoAR, type V3 } from "../../ar-planos.ts";
import { crearMesaVista, type MesaVista } from "./ar-mesa-vista.ts";
import { crearAyudaMesa } from "./ar-mesa-ayuda.ts";
import { crearAgarreMesa, ALCANCE_MANO, ALCANCE_MANDO } from "./ar-mesa-manos.ts";
import { enBordeDeMesa, giroDeManos, mesaLlevada } from "./mesa-flotante.ts";
import { impactoMesa, puntoVuelo, radioLibre, TIEMPO_MAX } from "./ar-mesa-vuelo.ts";
import { TOLERANCIA } from "../../ar-planos.ts";

export type TipoMesa = "estanque" | "diana" | "canasta" | "mundo";
export type OpcionesMesa = {
  tipos: readonly TipoMesa[];
  ingles: boolean;
  anunciar: (s: string) => void;
  abrir: (tipo: TipoMesa, hit: THREE.Matrix4, cam: THREE.Camera, radio?: number) => Promise<boolean>;
};
export type MesaAR = JuegoAR & { elegir(tipo: TipoMesa): void; confirmar(): void; cancelar(): void };

/** Radius of the pond's footprint (m): the disc that must lie wholly on the floor. */
export const RADIO_ESTANQUE = 1.6;
const RADIO_MINIMO = 0.4;
/** Footprint shown for a dartboard (m). */
export const RADIO_DIANA = 0.3;
/** Footprint shown for the canasta (basketball arcade) (m): a small wall patch. */
export const RADIO_CANASTA = 0.4;
/** Footprint shown for the world capsule (m): a small table-top or floor patch. */
export const RADIO_MUNDO = 0.4;
/** No hit-test: the manual pond spot is put this far below the eyes (m); posaEstanque needs ≥ 0.4, local space has no absolute floor. */
const SUELO_BAJO_OJOS = 1.4;
/** Press by ray within this of a capsule's centre picks it (m). */
export const ALCANCE_RAYO = 0.09;
/** A ray press this soon (s) after a physical grab or throw is the same gesture arriving twice. */
export const ANTIDOBLE_S = 0.5;
/** A held capsule never leaves this ball around the table's centre (m). */
export const LIMITE_MESA = 2.5;

const TEXTO = {
  elige: ["Elige una cápsula en la mesa", "Pick a capsule on the table"],
  apunta: ["Sin detección: apunta al suelo o a la pared y confirma", "No detection: aim at the floor or wall and confirm"],
  confirma: ["Confirma el punto o cancela", "Confirm the spot or cancel"],
  nada: ["Sin impacto: vuelve a intentarlo o usa Colocar", "No hit: try again or use Place"],
  suelo: ["El estanque va en el suelo", "The pond goes on the floor"],
  horizontal: ["El mundo va en una mesa o en el suelo", "The world goes on a table or the floor"],
  pared: ["La diana va en una pared", "The dartboard goes on a wall"],
  paredCanasta: ["La canasta va en una pared", "The hoop goes on a wall"],
  cabe: ["Necesito 80 cm de suelo. Apunta más hacia el centro", "I need 80 cm of floor. Aim closer to the centre"],
  fallo: ["No se pudo abrir: vuelve a la mesa", "Could not open: back to the table"],
  puesta: ["Vuelta a la mesa", "Back to the table"],
  mover: ["Agarra el borde con las dos manos para mover la mesa", "Hold the rim with both hands to move the table"],
  sueltaDeja: ["Suelta para dejar la mesa aquí", "Let go to leave the table here"],
  otraMano: ["Y la otra mano", "Other hand too"],
} as const;

const dot3 = (a: V3, b: THREE.Vector3) => a[0] * b.x + a[1] * b.y + a[2] * b.z;

/** A pose matrix at `p` whose y axis is `n` (the surface's normal). */
export function matrizEnPunto(p: THREE.Vector3, n: THREE.Vector3): THREE.Matrix4 {
  const y = n.clone().normalize();
  const ref = Math.abs(y.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const x = new THREE.Vector3().crossVectors(ref, y).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p);
}

export function crearMesaAR(o: OpcionesMesa): MesaAR {
  const L = o.ingles ? 1 : 0;
  const vista: MesaVista = crearMesaVista(o.tipos);
  const ayuda = crearAyudaMesa(o.ingles, o.anunciar);
  const agarre = crearAgarreMesa();
  const root = new THREE.Group();
  root.name = "ar-mesa";
  root.add(vista.root, ayuda.root);

  // visuals owned here: hands, ray, flight ball, footprint
  const geo: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [];
  const mk = <T extends THREE.BufferGeometry>(g: T) => { geo.push(g); return g; };
  const mm = (color: number) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }); mats.push(m); return m; };
  const bola = new THREE.Mesh(mk(new THREE.SphereGeometry(0.03, 12, 8)), mm(PAPEL_GAFAS));
  bola.visible = false;
  const manoVis = new Map<string, THREE.Mesh>();
  const rayoGeo = mk(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]));
  const rayoMat = new THREE.LineBasicMaterial({ color: LETRA }); mats.push(rayoMat);
  const rayoVis = new THREE.Line(rayoGeo, rayoMat);
  rayoVis.visible = false;
  const huellaMat = mm(CONTORNO);
  const huella = new THREE.Mesh(mk(new THREE.RingGeometry(0.92, 1, 40)), huellaMat); // unit ring, scaled to the footprint
  huella.name = "huella-ar";
  huella.visible = false;
  root.add(bola, rayoVis, huella);

  type Modo = "mesa" | "elegida" | "cogida" | "vuelo" | "abriendo";
  let modo: Modo = "mesa", vivo = true;
  let elegida: TipoMesa | null = null;
  let planos: readonly PlanoAR[] = [];
  let hit: THREE.Matrix4 | null = null, camara: THREE.Camera | null = null;
  let reloj = 0, tFisico = -Infinity, rayoHasta = 0;
  const casa = new Map<TipoMesa, THREE.Vector3>();
  const delta = new THREE.Vector3();
  let foco: TipoMesa | null = null;
  function apuntada(origen: THREE.Vector3, dir: THREE.Vector3) {
    let tipo: TipoMesa | null = null, mejor = ALCANCE_RAYO ** 2;
    for (const [t, centro] of casa) {
      delta.subVectors(centro, origen);
      const s = delta.dot(dir);
      if (s <= 0) continue;
      const d = delta.addScaledVector(dir, -s).lengthSq();
      if (d < mejor) { tipo = t; mejor = d; }
    }
    return tipo;
  }
  let puesta = false;
  // manual spot (no hit-test): point + normal, and the plane it lies on if one is known
  let manual: { p: THREE.Vector3; n: THREE.Vector3 } | null = null;
  // flight
  let v0 = new THREE.Vector3(), p0 = new THREE.Vector3(), tVuelo = 0, tFin = 0;
  let impacto: ReturnType<typeof impactoMesa> = null, tipoVuelo: TipoMesa | null = null;

  const decir = (k: keyof typeof TEXTO) => ayuda.mensaje(TEXTO[k][L]);
  const piezaPos = (): Map<TipoMesa, THREE.Vector3> => {
    const m = new Map<TipoMesa, THREE.Vector3>();
    for (const [t, ob] of vista.piezas) m.set(t, ob.position.clone());
    return m;
  };

  function colocarSiHaceFalta(cam: THREE.Camera): void {
    camara = cam;
    if (puesta || !vista.piezas.size) return;
    vista.colocar(cam);
    if (!vista.piezas.size) return;
    let c = new THREE.Vector3(), n = 0, rotY = 0;
    for (const [t, ob] of vista.piezas) { casa.set(t, ob.position.clone()); c.add(ob.position); n++; rotY = ob.rotation.y; }
    c.divideScalar(n);
    ayuda.root.position.set(c.x, c.y + 0.2, c.z);
    ayuda.root.rotation.set(0, rotY, 0);
    puesta = true;
  }

  // — carrying the table (the same hands on the same rim as the darts table; one hand alone only says «other hand too») —
  const llevan = new Map<string, true>(); // the hands closed on the rim
  let llevando = false, pistaOtra = false;
  let desde: { pos: { x: number; y: number; z: number }; yaw: number; centro: THREE.Vector3; giro: number } | null = null;
  const punto = (h: ManoAR, out: THREE.Vector3): THREE.Vector3 =>
    h.pinza ? out.copy(h.pinza) : out.setFromMatrixPosition(h.grip).add(delta.set(0, 0, -1).transformDirection(h.grip).multiplyScalar(h.mano ? 0.06 : 0.07));
  /** A capsule within the hand's reach is a capsule to pick, never a rim to carry by. */
  const juntoACapsula = (h: ManoAR): boolean => {
    const r = h.mano ? ALCANCE_MANO : ALCANCE_MANDO, q = new THREE.Vector3();
    for (const c of casa.values()) {
      if ((h.pinza && h.pinza.distanceTo(c) <= r) || (h.palma && h.palma.distanceTo(c) <= r) || q.setFromMatrixPosition(h.grip).distanceTo(c) <= r) return true;
    }
    return false;
  };
  function dejarMesa(): void {
    if (!llevando) return;
    llevando = false; desde = null; pistaOtra = false;
    ayuda.foco(null, false);
  }
  function llevarMesa(m: ManoAR[]): ManoAR[] {
    const base = vista.pose();
    if (!puesta || !base || (modo !== "mesa" && modo !== "elegida")) { dejarMesa(); llevan.clear(); return m; }
    const presentes = new Set(m.map((h) => h.lado));
    for (const l of [...llevan.keys()]) if (!presentes.has(l)) llevan.delete(l);
    const q = new THREE.Vector3();
    let sobre = false; // an open hand over the rim: say how the table is carried
    for (const h of m) {
      const g = q.setFromMatrixPosition(h.grip), p = punto(h, new THREE.Vector3());
      const enBorde = enBordeDeMesa(g, base.pos) || enBordeDeMesa(p, base.pos) || (!!h.pinza && enBordeDeMesa(h.pinza, base.pos));
      if (enBorde && !h.cerrada && !juntoACapsula(h)) sobre = true;
      if (h.cerrada && (llevan.has(h.lado) || (enBorde && !juntoACapsula(h)))) llevan.set(h.lado, true); else llevan.delete(h.lado);
    }
    const dos = m.filter((h) => llevan.has(h.lado));
    if (dos.length >= 2) {
      const a = punto(dos[0], new THREE.Vector3()), b = punto(dos[1], new THREE.Vector3());
      const centro = a.clone().add(b).multiplyScalar(0.5), giro = giroDeManos(a, b);
      if (!llevando) {
        llevando = true; desde = { pos: base.pos, yaw: base.yaw, centro, giro };
        modo = "mesa"; elegida = null; huella.visible = false; decir("sueltaDeja");
      }
      const n = mesaLlevada(desde!, { centro, giro });
      vista.mover(n, n.yaw);
      const p0 = vista.piezas;
      for (const [t, ob] of p0) casa.set(t, ob.position.clone());
      let c = new THREE.Vector3();
      for (const ob of p0.values()) c.add(ob.position);
      if (p0.size) c.divideScalar(p0.size);
      ayuda.root.position.set(c.x, c.y + 0.2, c.z); ayuda.root.rotation.set(0, n.yaw, 0);
    } else {
      dejarMesa();
      if (dos.length === 1 && modo === "mesa") { decir("otraMano"); pistaOtra = true; }
      else if (dos.length === 0 && sobre && modo === "mesa") { decir("mover"); pistaOtra = true; }
      else if (dos.length === 0 && pistaOtra) { pistaOtra = false; ayuda.foco(null, false); }
    }
    return llevando ? [] : m.filter((h) => !llevan.has(h.lado));
  }

  const volverCasa = (t: TipoMesa) => { const ob = vista.piezas.get(t), c = casa.get(t); if (ob && c) { ob.position.copy(c); ob.visible = true; } };
  function restaurar(): void { // the table as it was: nothing destroyed
    for (const t of casa.keys()) volverCasa(t);
    modo = "mesa"; elegida = null; manual = null; impacto = null; tipoVuelo = null;
    bola.visible = false; huella.visible = false; rayoVis.visible = false;
    agarre.cancelar();
    foco = null;
    ayuda.foco(null, false);
  }

  /** Is this spot right for the type? `n` points toward the thrower. */
  function evaluar(tipo: TipoMesa, p: THREE.Vector3, n: THREE.Vector3, pl: PlanoAR | undefined): { ok: boolean; razon: keyof typeof TEXTO | ""; radio?: number } {
    if (tipo === "estanque") {
      if (n.y < 0.9 || (pl && pl.clase !== "suelo" && pl.clase !== "horizontal")) return { ok: false, razon: "suelo" };
      const libre = pl && pl.poligono.length >= 3 ? radioLibre(p, pl, TOLERANCIA) : RADIO_MINIMO;
      if (!Number.isFinite(libre) || libre < RADIO_MINIMO - 1e-6) return { ok: false, razon: "cabe" };
      return { ok: true, razon: "", radio: Math.max(RADIO_MINIMO, Math.min(RADIO_ESTANQUE, libre)) };
    }
    if (tipo === "mundo") {
      if (n.y < 0.9 || (pl && pl.clase !== "suelo" && pl.clase !== "horizontal")) return { ok: false, razon: "horizontal" };
      return { ok: true, razon: "" };
    }
    if (Math.abs(n.y) > 0.3 || (pl && pl.clase !== "pared")) return { ok: false, razon: tipo === "canasta" ? "paredCanasta" : "pared" };
    return { ok: true, razon: "" };
  }
  const planoEn = (p: THREE.Vector3): PlanoAR | undefined => {
    const r = impactoSobre([p.x, p.y, p.z], planos);
    return r.tipo === "plano" ? r.plano : undefined;
  };
  const hitPN = (m: THREE.Matrix4) => {
    const e = m.elements;
    return { p: new THREE.Vector3(e[12], e[13], e[14]), n: new THREE.Vector3(e[4], e[5], e[6]).normalize() };
  };

  /** Nearest bounded plane along a ray (any class), else a spot 2 m ahead with the type's own normal. */
  function puntoDeRayo(r: RayoAR, tipo: TipoMesa): { p: THREE.Vector3; n: THREE.Vector3 } {
    const d = r.dir.clone().normalize();
    let mejor: { t: number; p: THREE.Vector3; n: THREE.Vector3 } | null = null;
    for (const pl of planos) {
      if (!pl.poligono.length) continue;
      const den = dot3(pl.normal, d);
      if (Math.abs(den) < 1e-6) continue;
      const t = (dot3(pl.normal, new THREE.Vector3(pl.origen[0], pl.origen[1], pl.origen[2]).sub(r.origen))) / den;
      if (t <= 0 || (mejor && t >= mejor.t)) continue;
      const p = r.origen.clone().addScaledVector(d, t);
      if (impactoSobre([p.x, p.y, p.z], [pl]).tipo !== "plano") continue;
      const n = new THREE.Vector3(...pl.normal); if (n.dot(d) > 0) n.negate();
      mejor = { t, p, n };
    }
    if (mejor) return { p: mejor.p, n: mejor.n };
    if (tipo === "estanque") { // never a spot at eye height: drop it to the floor under the gaze, relative to the eyes
      const ojoY = camara ? camara.getWorldPosition(new THREE.Vector3()).y : r.origen.y;
      const y = ojoY - SUELO_BAJO_OJOS;
      const t = d.y < -0.05 ? (y - r.origen.y) / d.y : Infinity;
      const p = t >= 0.8 && t <= 4 ? r.origen.clone().addScaledVector(d, t) : r.origen.clone().addScaledVector(new THREE.Vector3(d.x, 0, d.z).normalize().multiplyScalar(1.8), 1);
      p.y = y;
      return { p, n: new THREE.Vector3(0, 1, 0) };
    }
    const p = r.origen.clone().addScaledVector(d, 2);
    const n = tipo === "mundo" ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(-d.x, 0, -d.z).normalize();
    if ((tipo === "diana" || tipo === "canasta") && !(n.length() > 0.5)) n.set(0, 0, 1);
    return { p, n };
  }

  function mostrarHuella(tipo: TipoMesa | null, p: THREE.Vector3 | null, n: THREE.Vector3 | null, ok: boolean, radio = RADIO_MINIMO): void {
    if (!tipo || !p || !n) { huella.visible = false; return; }
    const r = tipo === "estanque" ? radio : tipo === "mundo" ? RADIO_MUNDO : tipo === "canasta" ? RADIO_CANASTA : RADIO_DIANA;
    huella.visible = true;
    huellaMat.color.setHex(ok ? CONTORNO : PELIGRO);
    huella.scale.set(r, r, 1);
    huella.position.copy(p).addScaledVector(n, 0.01);
    huella.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().normalize());
  }

  /** The spot to preview/confirm for the chosen type: the hit-test's if there is one, else the manual one. */
  function destinoActual(): { p: THREE.Vector3; n: THREE.Vector3; manual: boolean } | null {
    if (hit) { const h = hitPN(hit); return { ...h, manual: false }; }
    if (manual) return { ...manual, manual: true };
    return null;
  }
  function refrescarHuella(): void {
    if (!elegida || (modo !== "elegida")) return;
    const d = destinoActual();
    if (!d) { mostrarHuella(null, null, null, false); return; }
    const ev = evaluar(elegida, d.p, d.n, planoEn(d.p));
    mostrarHuella(elegida, d.p, d.n, ev.ok, ev.radio);
  }

  async function abrirEn(tipo: TipoMesa, p: THREE.Vector3, n: THREE.Vector3, radio?: number): Promise<void> {
    const cam = camara;
    if (!cam) { decir("fallo"); restaurar(); return; }
    modo = "abriendo"; huella.visible = false; bola.visible = false;
    let ok = false;
    try { ok = await o.abrir(tipo, matrizEnPunto(p, n), cam, radio); } catch { ok = false; }
    if (!vivo) return;
    restaurar();
    if (!ok) decir("fallo");
  }

  function elegirTipo(tipo: TipoMesa): void {
    if (!vivo || !vista.piezas.has(tipo) || modo === "vuelo" || modo === "abriendo" || modo === "cogida") return;
    elegida = tipo; modo = "elegida"; manual = null;
    ayuda.foco(tipo, false);
    if (!hit) decir("apunta");
    refrescarHuella();
  }

  function lanzar(tipo: TipoMesa, pos: THREE.Vector3, vel: THREE.Vector3): void {
    tipoVuelo = tipo; p0 = pos.clone(); v0 = vel.clone(); tVuelo = 0;
    impacto = impactoMesa(p0, v0, planos);
    tFin = impacto ? impacto.tiempo : TIEMPO_MAX;
    vista.piezas.get(tipo)!.visible = false;
    bola.visible = true; bola.position.copy(p0);
    modo = "vuelo";
  }
  function terminarVuelo(): void {
    const tipo = tipoVuelo!, imp = impacto;
    bola.visible = false;
    if (!imp) { restaurar(); decir("nada"); return; }
    if (imp.plano.clase === "horizontal" && tipo === "estanque") { // a table is no pond: place it by hand
      restaurar(); decir("apunta"); return;
    }
    const n = new THREE.Vector3(...imp.plano.normal);
    const vi = new THREE.Vector3(v0.x, v0.y - 9.81 * imp.tiempo, v0.z); // velocity on arrival
    if (n.dot(vi) > 0) n.negate(); // facing the thrower
    const ev = evaluar(tipo, imp.punto, n, imp.plano);
    if (!ev.ok) { restaurar(); decir(ev.razon === "" ? "nada" : ev.razon); return; }
    void abrirEn(tipo, imp.punto, n, ev.radio);
  }

  const mesa: MesaAR = {
    root,
    superficie(h, cam) {
      if (!vivo) return;
      hit = h ? h.clone() : null;
      colocarSiHaceFalta(cam);
      refrescarHuella();
    },
    pulsar(rayo, cam) {
      if (!vivo || !rayo) return;
      colocarSiHaceFalta(cam);
      if (modo === "cogida" || modo === "vuelo" || modo === "abriendo") return;
      if (reloj - tFisico < ANTIDOBLE_S) return; // the same gesture, arrived as a ray press
      { const b = vista.pose(); if (llevando || llevan.size || (b && enBordeDeMesa(rayo.origen, b.pos))) { tFisico = reloj; return; } } // a hand closing on the rim to carry the table: its trigger is not a choice
      const d = rayo.dir.clone().normalize();
      const cerca = apuntada(rayo.origen, d);
      rayoVis.visible = true; rayoHasta = reloj + 1.5;
      rayoVis.position.copy(rayo.origen);
      rayoVis.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d);
      rayoVis.scale.set(1, 1, 3);
      if (cerca) { elegirTipo(cerca); return; }
      if (modo === "elegida" && elegida) {
        if (hit || manual) { mesa.confirmar(); return; }
        manual = puntoDeRayo(rayo, elegida); decir("confirma");
        refrescarHuella();
      } else decir("elige");
    },
    soltar() { /* a release changes nothing: choosing and confirming are separate, explicit acts */ },
    mandos(m: ManoAR[], t: number) {
      if (!vivo) return;
      const vistos = new Set<string>();
      let senalada: TipoMesa | null = null;
      for (const h of m) {
        vistos.add(h.lado);
        let v = manoVis.get(h.lado);
        if (!v) { v = new THREE.Mesh(mk(new THREE.SphereGeometry(0.015, 8, 6)), mm(h.mano ? PAPEL_GAFAS : CONTORNO)); v.name = `mano-${h.lado}`; manoVis.set(h.lado, v); root.add(v); }
        v.visible = true;
        const q = h.pinza ?? h.palma ?? new THREE.Vector3().setFromMatrixPosition(h.grip);
        v.position.copy(q);
        if (modo === "mesa" && h.apunta && !h.cerrada) senalada ??= apuntada(h.dedos?.[1] ?? q, h.apunta);
        (v.material as THREE.MeshBasicMaterial).color.setHex(h.cerrada ? ACCION : (h.mano ? PAPEL_GAFAS : CONTORNO));
      }
      for (const [l, v] of manoVis) if (!vistos.has(l)) v.visible = false;
      if (modo === "mesa" && foco !== senalada) { foco = senalada; ayuda.foco(foco, false); }
      if (modo === "vuelo" || modo === "abriendo") return;
      if (!puesta) return;
      const libres = llevarMesa(m);
      // while the table is carried the capsule reader still sees the hands (it must know they are closed) but no capsule to take
      for (const e of agarre.paso(llevando ? m : libres, t, llevando ? new Map() : piezaPos())) {
        tFisico = reloj;
        const ob = vista.piezas.get(e.tipo);
        if (e.accion === "coger") {
          if (modo === "elegida") { elegida = null; huella.visible = false; }
          modo = "cogida";
          ayuda.foco(e.tipo, true);
        } else if (e.accion === "mover") {
          if (ob) {
            const c = casa.get(e.tipo)!;
            const dir = e.pos.clone().sub(c), l = dir.length();
            ob.position.copy(l > LIMITE_MESA ? c.clone().addScaledVector(dir, LIMITE_MESA / l) : e.pos);
            if (Math.hypot(ob.position.x - c.x, ob.position.z - c.z) < 0.22) ob.position.y = Math.max(c.y, ob.position.y);
          }
        } else if (e.accion === "lanzar") {
          lanzar(e.tipo, e.pos, e.vel);
        } else { // devolver: put down, back on the table
          volverCasa(e.tipo); modo = "mesa"; ayuda.foco(null, false);
        }
      }
    },
    update(dt, cam) {
      if (!vivo) return;
      colocarSiHaceFalta(cam);
      reloj += Math.max(0, dt);
      if (rayoVis.visible && reloj > rayoHasta) rayoVis.visible = false;
      if (modo === "vuelo") {
        tVuelo += dt;
        bola.position.copy(puntoVuelo(p0, v0, Math.min(tVuelo, tFin)));
        if (tVuelo >= tFin) terminarVuelo();
      }
    },
    elegir: elegirTipo,
    confirmar() {
      if (!vivo) return;
      if (modo !== "elegida" || !elegida) { if (modo === "mesa") decir("elige"); return; }
      const d = destinoActual();
      if (!d) { decir("apunta"); return; }
      const ev = evaluar(elegida, d.p, d.n, planoEn(d.p));
      if (!ev.ok) { decir(ev.razon === "" ? "nada" : ev.razon); return; }
      void abrirEn(elegida, d.p, d.n, ev.radio);
    },
    cancelar() {
      if (!vivo || modo === "abriendo") return;
      const habia = modo !== "mesa";
      restaurar();
      if (habia) decir("puesta");
    },
    fin() {
      if (!vivo) return;
      vivo = false;
      agarre.cancelar(); ayuda.fin(); vista.fin();
      for (const g of geo) g.dispose();
      for (const m of mats) m.dispose();
      root.clear(); manoVis.clear(); casa.clear();
    },
    planos(ps) {
      if (!vivo) return;
      planos = ps.slice();
      refrescarHuella();
    },
  };
  return mesa;
}
