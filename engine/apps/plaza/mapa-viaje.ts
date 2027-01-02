// The destination (waypoint) and the trips: «Ir», «Teletransportar», «Volver» and the arrival.
import { enPalabras } from "../../packages/client/src/mapa.ts";
import { frase } from "../../packages/client/src/ir-andando.ts";
import type { Fin } from "../../packages/client/src/ir-andando.ts";
import { tx } from "../../packages/feature/src/idioma.ts";
import type { HostMapa, Vec, EstadoMapa } from "./mapa-contexto.ts";

const LLEGADA_M = 2.5;             // a waypoint this close is reached (and cleared, with a notice)

export function crearViaje(c: {
  h: HostMapa; est: EstadoMapa;
  /** The notice at the top, also read aloud. */
  anunciar(texto: string): void;
  cerrarVentana(): void; pintarDetalle(): void;
  /** The destination changed: every map, the list and the detail card are written again. */
  cambio(): void;
}) {
  const { h, est, anunciar, cerrarVentana, pintarDetalle, cambio } = c;
  // C2: «Ir» remembers where you were so «Volver» takes you back (the server still spaces trips by a few seconds)
  let origenViaje: (Vec & { nombre: string }) | null = null;
  let dejarRespuesta: (() => void) | undefined;
  // Sending is not arrival. A refused trip (including a return during the cooldown) must keep the previous way back.
  function alLlegar(origen: typeof origenViaje): void {
    dejarRespuesta?.();
    const ctl = h.otros?.().viajar;
    if (!ctl?.alCambiar) { origenViaje = origen; return; }
    dejarRespuesta = ctl.alCambiar((que: string) => {
      if (que !== "viaje") return;
      dejarRespuesta?.(); dejarRespuesta = undefined;
      if (ctl.estado.viaje?.ok) { origenViaje = origen; pintarDetalle(); }
    });
  }
  function irA(m: { id: string; nombre: string; x: number; z: number }): void {
    if (!h.teletransporte?.activo()) return;
    const { yo } = est;
    const antes = yo ? { x: yo.x, z: yo.z, nombre: tx("where you were", "donde estabas") } : null;
    h.andar?.parar(); // a trip by teleport replaces a walk
    const r = h.teletransporte.ir(m.x, m.z, m.nombre);
    if (r && r.ok === false) { anunciar(r.why); return; } // refused before leaving: the window stays, with the reason in a notice
    if (antes) alLlegar(antes);
    cerrarVentana();
    anunciar(tx(`Going to ${m.nombre}…`, `Vas a ${m.nombre}…`));
    h.alIr?.({ id: m.id, nombre: m.nombre, x: m.x, z: m.z });
    pintarDetalle();
  }
  // MIS-257: «Ir» — the avatar walks to the point over the ground (the page feeds the stick; walls stop it, a hand on the
  // controls stops it). The point is marked as the destination too (a column of light and a marker on both maps), the
  // big map closes so you see yourself go, and every ending says why in a notice (an arrival is said by quitarDestino).
  const decir = anunciar; // the notice shows at the top (paneles.ts) and is read aloud
  function irAndando(m: { id: string; nombre: string; x: number; z: number }): boolean {
    if (!h.andar) return false;
    const r = h.andar.ir({ x: m.x, z: m.z, nombre: m.nombre });
    if (!r.ok) { decir(frase(r.motivo, m.nombre)); return false; }
    if (!est.destino || est.destino.id !== m.id) marcarDestino(m);
    decir(frase("empieza", m.nombre));
    cerrarVentana(); // close the window so you see yourself walk
    pintarDetalle();
    return true;
  }
  /** The page tells the map a walk ended (the words were already said): an arrival clears the marker it was walking to. */
  function andandoTermino(f: Fin): void {
    const { destino } = est;
    if (f.motivo === "llegada" && destino && destino.x === f.destino.x && destino.z === f.destino.z) quitarDestino(null);
    pintarDetalle();
  }
  function volver(): boolean {
    if (!origenViaje || !h.teletransporte?.activo()) return false;
    const o = origenViaje;
    const r = h.teletransporte.ir(o.x, o.z, o.nombre);
    if (r && r.ok === false) { anunciar(r.why); return false; }
    alLlegar(null);
    cerrarVentana();
    anunciar(tx(`Going back to ${o.nombre}…`, `Vuelves a ${o.nombre}…`));
    pintarDetalle();
    return true;
  }
  function marcarDestino(m: { id: string; nombre: string; x: number; z: number }): void {
    if (est.destino && est.destino.id === m.id) { quitarDestino("quitado"); return; }
    quitarDestino(null);
    const { yo } = est;
    const texto = tx(`Destination: ${m.nombre}`, `Destino: ${m.nombre}`);
    let baliza = -1;
    if (h.view.waypoint) baliza = h.view.waypoint(m.x, m.z, texto); else h.view.beacon(m.x, m.z, texto, 10 * 60_000);
    const d = yo ? Math.hypot(m.x - yo.x, m.z - yo.z) : Infinity;
    est.destino = { id: m.id, nombre: m.nombre, x: m.x, z: m.z, baliza, lejos: d > LLEGADA_M + 2 };
    anunciar(tx(`Destination set: ${m.nombre}, ${yo ? enPalabras(m.x - yo.x, m.z - yo.z) : ""}.`, `Destino marcado: ${m.nombre}, ${yo ? enPalabras(m.x - yo.x, m.z - yo.z) : ""}.`));
    cambio();
  }
  function quitarDestino(motivo: "quitado" | "llegada" | null): void {
    const { destino } = est;
    if (!destino) return;
    if (destino.baliza >= 0) h.view.dropWaypoint?.(destino.baliza);
    const n = destino.nombre;
    est.destino = null;
    if (motivo === "quitado") anunciar(tx(`Destination cleared: ${n}.`, `Destino quitado: ${n}.`));
    if (motivo === "llegada") anunciar(tx(`You have arrived: ${n}.`, `Has llegado: ${n}.`));
    cambio();
  }
  function comprobarLlegada(): void {
    const { destino, yo } = est;
    if (!destino || !yo) return;
    const d = Math.hypot(destino.x - yo.x, destino.z - yo.z);
    destino.lejos ||= d > LLEGADA_M + 2;
    if (destino.lejos && d < LLEGADA_M) quitarDestino("llegada");
  }

  return { irA, irAndando, andandoTermino, volver, marcarDestino, quitarDestino, comprobarLlegada, puedeVolver: (): boolean => origenViaje !== null };
}
