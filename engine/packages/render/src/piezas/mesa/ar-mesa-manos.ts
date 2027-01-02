// AR5 — grabbing the table's capsules with a tracked hand or a controller (a pure reader: hands in, events out; no scene, no rays).
// Each frame `paso` gets the hands (world metres, as ar.ts gives them), the time in ms and where each capsule is. It says what happened:
//   coger    a hand that CLOSED this frame (a pinch, a fist, the grip button) within reach of a capsule takes the nearest one;
//   mover    every frame while held: where the hand is and how fast it moves (m/s);
//   lanzar   the hand opened while moving fast: a throw, with the speed of the last ~100 ms;
//   devolver the hand opened slowly (put it down on the table), or the hand was lost for good (never a throw), speed zero.
// One capsule at a time, one holder at a time. A hand that is already closed when it arrives (a fist passing by, a wrist menu being
// pressed) never grabs: it must open and close again. The other hand closing on the held capsule takes it over («mover» with the new side).
// A hand missing for less than LOSS_MS keeps the grip (tracking blinks); after that the capsule is put down where it was.
// Not here: crossing the table (the integrator clamps the position it gets), ray presses (the integrator), the rules of the Bolsa.
//   cost: a few vectors per event; samples are a short array trimmed every frame; nothing is read when no hand is listed and nothing is held.
import * as THREE from "three/webgpu";
import type { ManoAR } from "../../ar.ts";

export type TipoMesa = "estanque" | "diana" | "canasta" | "mundo";
export type EventoAgarre = { accion: "coger" | "mover" | "lanzar" | "devolver"; tipo: TipoMesa; pos: THREE.Vector3; vel: THREE.Vector3; lado: string };

/** Reach (m) from the hand's pinch point or palm to a capsule's centre (a capsule's radius is about 5 cm). */
export const ALCANCE_MANO = 0.09;
/** Reach (m) from a controller's grip: it is held, not pinched. */
export const ALCANCE_MANDO = 0.12;
/** Throw speed from this (m/s); slower is a put-down. */
export const VEL_LANZAR = 1.0;
/** Throw speed never above this (m/s). */
export const VEL_MAX = 10;
/** The speed is read over this window (ms) before the release. */
export const VENTANA_MS = 100;
/** A holder missing this long (ms) puts the capsule down. */
export const PERDIDA_MS = 250;

const ORDEN: readonly TipoMesa[] = ["estanque", "diana", "canasta", "mundo"];

type Muestra = { t: number; p: THREE.Vector3 };

export function crearAgarreMesa(): {
  paso(m: ManoAR[], t: number, piezas: ReadonlyMap<TipoMesa, THREE.Vector3>): EventoAgarre[];
  cancelar(): void;
} {
  const cerradaAntes = new Map<string, boolean>();
  let tipo: TipoMesa | null = null, lado = "";
  let ultima = new THREE.Vector3(); // the last point the holder was seen at
  let perdidaDesde = -1, tPrev = -Infinity;
  let muestras: Muestra[] = [];

  const reset = () => { tipo = null; lado = ""; perdidaDesde = -1; muestras = []; };

  /** Where a hand holds: pinch point, else palm, else the grip. */
  const punto = (h: ManoAR, out: THREE.Vector3) => (h.pinza ? out.copy(h.pinza) : h.palma ? out.copy(h.palma) : out.setFromMatrixPosition(h.grip));
  const alcance = (h: ManoAR) => (h.mano ? ALCANCE_MANO : ALCANCE_MANDO);
  /** Nearest distance from any of the hand's reference points (pinch, palm, grip) to `c`. */
  const distancia = (h: ManoAR, c: THREE.Vector3): number => {
    let d = Infinity;
    if (h.pinza) d = Math.min(d, h.pinza.distanceTo(c));
    if (h.palma) d = Math.min(d, h.palma.distanceTo(c));
    if (!h.pinza && !h.palma) d = Math.min(d, new THREE.Vector3().setFromMatrixPosition(h.grip).distanceTo(c));
    return d;
  };
  const velocidad = (): THREE.Vector3 => {
    const v = new THREE.Vector3();
    if (muestras.length < 2) return v;
    const a = muestras[0], b = muestras[muestras.length - 1], dt = (b.t - a.t) / 1000;
    if (dt <= 0) return v;
    v.copy(b.p).sub(a.p).divideScalar(dt);
    if (v.length() > VEL_MAX) v.setLength(VEL_MAX);
    return v;
  };
  const anota = (t: number, p: THREE.Vector3) => {
    muestras.push({ t, p: p.clone() });
    while (muestras.length > 2 && t - muestras[1].t >= VENTANA_MS) muestras.shift();
  };
  const evento = (accion: EventoAgarre["accion"], p: THREE.Vector3, v: THREE.Vector3): EventoAgarre => ({ accion, tipo: tipo!, pos: p.clone(), vel: v.clone(), lado });

  return {
    paso(m, t, piezas) {
      const out: EventoAgarre[] = [];
      if (t < tPrev) { muestras = []; } // the clock went back: the old speed means nothing
      tPrev = t;
      const porLado = new Map<string, ManoAR>();
      for (const h of m) if (!porLado.has(h.lado)) porLado.set(h.lado, h);
      const pasada = new Map<string, boolean>();
      for (const [l, h] of porLado) pasada.set(l, h.cerrada === true);
      const antes = new Map(cerradaAntes);
      cerradaAntes.clear();
      for (const [l, c] of pasada) cerradaAntes.set(l, c);

      if (tipo !== null) {
        if (!piezas.has(tipo)) { reset(); return out; } // the integrator removed it: nothing to put down
        const h = porLado.get(lado);
        if (!h) {
          if (perdidaDesde < 0) { perdidaDesde = t; muestras = []; }
          if (t - perdidaDesde >= PERDIDA_MS) { out.push(evento("devolver", ultima, new THREE.Vector3())); reset(); }
          return out;
        }
        perdidaDesde = -1;
        // handoff: the other hand closes on the held capsule this frame
        if (h.cerrada) {
          for (const [l2, h2] of porLado) {
            if (l2 === lado || h2.cerrada !== true || antes.get(l2) === true) continue;
            if (distancia(h2, ultima) <= alcance(h2)) { lado = l2; muestras = []; break; }
          }
        }
        const quien = porLado.get(lado)!;
        const q = punto(quien, new THREE.Vector3());
        anota(t, q); ultima.copy(q);
        if (quien.cerrada === true) { out.push(evento("mover", q, velocidad())); return out; }
        const v = velocidad();
        out.push(evento(v.length() >= VEL_LANZAR ? "lanzar" : "devolver", q, v.length() >= VEL_LANZAR ? v : new THREE.Vector3()));
        reset();
        return out;
      }

      // nothing held: a hand that closed THIS frame (it was open or absent... absent counts as «already closed») takes the nearest capsule
      for (const [l, h] of porLado) {
        if (h.cerrada !== true || antes.get(l) !== false) continue;
        let mejor: TipoMesa | null = null, dm = Infinity;
        for (const k of ORDEN) {
          const c = piezas.get(k); if (!c) continue;
          const d = distancia(h, c);
          if (d <= alcance(h) && d < dm) { dm = d; mejor = k; }
        }
        if (!mejor) continue;
        tipo = mejor; lado = l; perdidaDesde = -1; muestras = [];
        const p = punto(h, new THREE.Vector3());
        ultima = p.clone(); anota(t, p);
        out.push(evento("coger", p, new THREE.Vector3()));
        break;
      }
      return out;
    },
    cancelar() { reset(); cerradaAntes.clear(); tPrev = -Infinity; ultima = new THREE.Vector3(); },
  };
}
