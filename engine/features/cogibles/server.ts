// cogibles — server part (v1, J4). The server owns who carries what: `coger` after `api.within` (nobody carrying it,
// you carrying nothing), `soltar` leaves it where you stand (the thing's `at` moves with it, so the area of interest
// follows), leaving the world drops it. While carried, its `radio` is 0 so no page offers «E: coger» on an empty floor.
// TIR1: `lanzar` throws what you carry. The page says how hard (0-100) and where it aims; the SERVER clamps both, takes the thing out
// of the hand and flies it (gravity, one step per tick, `api.onTick`) until it lands; it stays where it lands, like a drop. While it
// flies its `radio` is 0 and nobody may take it. Flat floor: it lands at the height of the thrower's feet (0 when airborne).
import { serverPart } from "../../packages/feature/src/index.ts";
import { conmutable } from "../interruptor.ts";
import type { Msg, ServerApi } from "../../packages/feature/src/index.ts";
import { cogibles, CERCA_M, EN_MANOS_MAX, MANOS_MAX, REPETIDO_TICKS, NADIE, LANZAR_V_MIN, LANZAR_V_MAX, LANZAR_GRAVEDAD, LANZAR_VUELO_MAX_S, LANZAR_MANO_M, LANZAR_ADELANTE_M, LANZAR_ARRIBA_MAX, LANZAR_ABAJO_MAX } from "./feature.ts";
import type { WorldPart } from "../../packages/feature/src/index.ts";
import { interaccionesDelMundo } from "../interacciones.ts";
import { cortar } from "../valores.ts";

const TICK_HZ = 20;
const LIMITE_M = 1999; // the schema's world box (x, z within ±2000)
export type Velocidad = { vx: number; vy: number; vz: number; rapidez: number; hx: number; hz: number };
/** What a throw asks for, made safe: the charge (0-100) and the aim (any vector) become a velocity in m/s. Speed is clamped to
 *  LANZAR_V_MIN..LANZAR_V_MAX by the charge, the aim to LANZAR_ABAJO_MAX..LANZAR_ARRIBA_MAX of a unit vector. A string says why not. Pure. */
export function velocidadDeLanzamiento(fuerza: unknown, dx: unknown, dy: unknown, dz: unknown): Velocidad | string {
  const x = Number(dx), y = Number(dy), z = Number(dz);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return "Apunta hacia donde quieres lanzar.";
  const largo = Math.hypot(x, y, z);
  if (largo < 0.2) return "Apunta hacia donde quieres lanzar.";
  const h = Math.hypot(x, z) / largo;
  if (h < 0.05) return "Apunta hacia delante para lanzar, no recto arriba ni abajo.";
  const ey = Math.max(LANZAR_ABAJO_MAX, Math.min(LANZAR_ARRIBA_MAX, y / largo)), eh = Math.sqrt(1 - ey * ey);
  const hx = x / (h * largo), hz = z / (h * largo); // the unit direction on the ground
  const f = Math.max(0, Math.min(100, Math.round(Number.isFinite(Number(fuerza)) ? Number(fuerza) : 50)));
  const rapidez = LANZAR_V_MIN + ((LANZAR_V_MAX - LANZAR_V_MIN) * f) / 100;
  return { vx: hx * eh * rapidez, vy: ey * rapidez, vz: hz * eh * rapidez, rapidez, hx, hz };
}
type Vuelo = { x: number; y: number; z: number; vx: number; vy: number; vz: number; suelo: number; ox: number; oz: number; recorrido: number; tope: number; quien: number; ticks: number };

export type Cosa = { id: string; nombre: string; x: number; z: number; y?: number; modelo?: string; escala?: number; radio?: number; manos?: 1 | 2 };
export const ID_RE = /^[a-z0-9][a-z0-9-]{0,15}$/;
const SHA = /^[0-9a-f]{64}$/;
const entre = (v: unknown, min: number, max: number, def: number) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };

export function leerCosa(c: unknown): Cosa | string {
  const o = (c ?? {}) as Record<string, unknown>;
  if (!ID_RE.test(String(o.id))) return `id «${String(o.id).slice(0, 16)}»: minúsculas, cifras y guiones, hasta 16`;
  if (!Number.isFinite(Number(o.x)) || !Number.isFinite(Number(o.z))) return `«${o.id}»: x y z en metros`;
  if (o.modelo !== undefined && o.modelo !== "" && !SHA.test(String(o.modelo))) return `«${o.id}»: modelo debe ser el sha256 de un .glb`;
  return { id: String(o.id), nombre: cortar(String(o.nombre || "Cosa"), 60) || "Cosa", x: Number(o.x), z: Number(o.z), y: entre(o.y, -100, 500, 0), modelo: o.modelo ? String(o.modelo) : "", escala: entre(o.escala, 0.05, 4, 0.4), radio: entre(o.radio, 1, 16, 2), manos: Number(o.manos) === 2 ? 2 : 1 };
}

const enMundo: WorldPart = {
  files: ["interacciones.json"],
  load: (w) => {
    const { cosas, manos } = interaccionesDelMundo(w);
    return Array.isArray(cosas) ? crearCogibles({ cosas: cosas as Cosa[], manos }) : undefined;
  },
};
/** `manos`: 2 turns the two hands on for this world (a person holds two one-hand things or one two-hand thing, and taking another lets the oldest go); anything else = the old rule, one thing. */
export const crearCogibles = (opts: { cosas?: Cosa[]; manos?: unknown } = {}) => conmutable(serverPart(cogibles, (api: ServerApi) => {
  const capacidad = Number(opts.manos) === 2 ? MANOS_MAX : EN_MANOS_MAX;
  let tick = 0;
  const lista = new Map<string, Cosa>();
  for (const crudo of opts.cosas ?? []) {
    const c = leerCosa(crudo);
    if (typeof c === "string") { api.log(`cogibles: ${c}: no se pone`); continue; }
    if (c.modelo && !api.activo(c.modelo, "glb")) { api.log(`cogibles: «${c.id}»: este servidor no tiene el modelo ${c.modelo.slice(0, 12)}…: se dibuja la caja de la casa`); c.modelo = ""; }
    const v: Msg = { nombre: c.nombre, x: c.x, y: c.y, z: c.z, modelo: c.modelo ?? "", escala: c.escala, radio: c.radio, portador: NADIE, manos: c.manos === 2 ? 2 : 1, mano: 0 };
    if (api.state.set(c.id, v, { at: { x: c.x, z: c.z } })) lista.set(c.id, c); else api.log(`cogibles: la cosa «${c.id}» no cabe en el esquema y no se pone`);
  }
  if (lista.size) api.log(`cogibles: ${lista.size} cosa(s) que se cogen`);
  // what each person took, oldest first; the state says who truly carries it (a throw or a drop leaves a stale name here, filtered out)
  const orden = new Map<number, string[]>(), tomadaEn = new Map<string, number>();
  const llevaDe = (e: number): string[] => (orden.get(e) ?? []).filter((k) => Number(api.state.get(k)?.portador) === e);
  const costeDe = (k: string): number => Math.min(capacidad, lista.get(k)?.manos === 2 ? 2 : 1);
  const manoDe = (k: string): number => Number(api.state.get(k)?.mano) === 1 ? 1 : 0;

  api.on("coger", (e, m) => {
    const id = String(m.cosa ?? ""), c = lista.get(id), v = api.state.get(id);
    if (!c || !v) return api.rechazar(e, `No hay ninguna cosa «${cortar(id, 16)}».`);
    const portador = Number(v.portador);
    if (portador === e) { if (tick - (tomadaEn.get(id) ?? -1e9) <= REPETIDO_TICKS) return; return api.rechazar(e, `Ya llevas ${c.nombre}.`); } // a doubled press right after a take is not an error
    if (portador !== NADIE) return api.rechazar(e, `${c.nombre} la lleva ${api.nombreDe(portador)}.`);
    if (vuelos.has(id)) return api.rechazar(e, `${c.nombre} va por el aire.`);
    if (!api.within(e, id)) return api.rechazar(e, `Acércate a ${c.nombre} para cogerla.`);
    const coste = costeDe(id);
    if (capacidad === EN_MANOS_MAX && llevaDe(e).length >= EN_MANOS_MAX) return api.rechazar(e, `Ya llevas algo: suéltalo antes (Q).`);
    // two hands: when the new thing does not fit, the oldest one(s) drop at your feet, in the same breath as the take (one intent, one announcement)
    const sueltas: string[] = [];
    const usadas = () => llevaDe(e).reduce((n, k) => n + costeDe(k), 0);
    while (usadas() + coste > capacidad && llevaDe(e).length) { const viejo = llevaDe(e)[0]; sueltas.push(lista.get(viejo)!.nombre); soltar(e, viejo, false, true); }
    const libre = llevaDe(e).some((k) => manoDe(k) === 0) ? 1 : 0; // right hand first, then the left
    const p = api.position(e) ?? { x: c.x, z: c.z };
    api.state.set(id, { ...v, portador: e, radio: 0, x: p.x, z: p.z, mano: coste === 2 ? 0 : libre }, { at: { x: p.x, z: p.z } });
    orden.set(e, [...llevaDe(e).filter((k) => k !== id), id]); tomadaEn.set(id, tick);
    const mano = coste === 2 ? " con las dos manos" : capacidad === MANOS_MAX && libre === 1 ? " con la mano izquierda" : "";
    const texto = cortar(`${api.nombreDe(e)} ${sueltas.length ? `suelta ${sueltas.join(" y ")} y ` : ""}coge ${c.nombre}${mano}`, 120);
    api.emit("cambio", { quien: e, cosa: id, nombre: c.nombre, que: "cogida", texto }, { near: { x: p.x, z: p.z }, radius: CERCA_M });
    api.log(`[cogibles] ${texto}`);
  });

  function soltar(e: number, id: string, avisa: boolean, callado = false): boolean {
    const c = lista.get(id), v = api.state.get(id);
    if (!c || !v || Number(v.portador) !== e) return false;
    const p = api.position(e) ?? { x: Number(v.x), y: Number(v.y), z: Number(v.z) };
    api.state.set(id, { ...v, portador: NADIE, radio: c.radio, x: p.x, y: Math.max(0, p.y ?? 0), z: p.z }, { at: { x: p.x, z: p.z } });
    orden.set(e, (orden.get(e) ?? []).filter((k) => k !== id));
    if (callado) return true; // part of a take: that one event tells it all
    const texto = cortar(`${api.nombreDe(e)} suelta ${c.nombre}`, 120);
    api.emit("cambio", { quien: e, cosa: id, nombre: c.nombre, que: "soltada", texto }, { near: { x: p.x, z: p.z }, radius: CERCA_M });
    if (avisa) api.log(`[cogibles] ${texto}`);
    return true;
  }

  api.on("soltar", (e, m) => {
    const pedida = String(m.cosa ?? ""), mias = llevaDe(e);
    const id = pedida || mias.at(-1) || ""; // empty = the last one taken
    if (!id || !mias.includes(id)) return api.rechazar(e, pedida ? `No llevas «${cortar(pedida, 16)}».` : "No llevas nada.");
    soltar(e, id, true);
  });

  // ---- TIR1: the throw. The page says charge + aim; the server clamps, takes the thing out of the hand and flies it ----
  const vuelos = new Map<string, Vuelo>();
  const poner = (id: string, c: Cosa, v: Msg, x: number, y: number, z: number, radio: number) => {
    const px = Math.max(-LIMITE_M, Math.min(LIMITE_M, x)), pz = Math.max(-LIMITE_M, Math.min(LIMITE_M, z));
    api.state.set(id, { ...v, portador: NADIE, radio, x: px, y: Math.max(-100, Math.min(500, y)), z: pz }, { at: { x: px, z: pz } });
  };
  api.on("lanzar", (e, m) => {
    const pedida = String(m.cosa ?? ""), mias = llevaDe(e);
    const id = pedida || mias.find((k) => manoDe(k) === 0) || mias[0] || ""; // empty = the right hand's
    if (!id || !mias.includes(id)) return api.rechazar(e, pedida ? `No llevas «${cortar(pedida, 16)}».` : "No llevas nada.");
    const c = lista.get(id)!, v = api.state.get(id)!;
    const vel = velocidadDeLanzamiento(m.fuerza, m.dx, m.dy, m.dz);
    if (typeof vel === "string") return api.rechazar(e, vel);
    const p = api.position(e);
    if (!p) return;
    const x = p.x + vel.hx * LANZAR_ADELANTE_M, z = p.z + vel.hz * LANZAR_ADELANTE_M, y = p.y + LANZAR_MANO_M;
    const suelo = api.enSuelo(e) ? Math.max(0, p.y) : 0;
    // a wall in the line of the throw (the world's collision mesh, when it has one) stops it: it falls where it hit
    const golpe = api.rayo(e, { x: vel.vx, y: vel.vy, z: vel.vz }, 24);
    const tope = golpe ? Math.max(0, golpe.distancia - LANZAR_ADELANTE_M - 0.2) : Infinity;
    vuelos.set(id, { x, y, z, vx: vel.vx, vy: vel.vy, vz: vel.vz, suelo, ox: p.x, oz: p.z, recorrido: 0, tope, quien: e, ticks: 0 });
    poner(id, c, v, x, y, z, 0);
    const texto = cortar(`${api.nombreDe(e)} lanza ${c.nombre}`, 120);
    api.emit("cambio", { quien: e, cosa: id, nombre: c.nombre, que: "lanzada", texto }, { near: { x: p.x, z: p.z }, radius: CERCA_M });
    api.log(`[cogibles] ${texto}`);
  });
  api.onTick(() => {
    tick++;
    if (!vuelos.size) return;
    const dt = 1 / TICK_HZ;
    for (const [id, f] of [...vuelos]) {
      const c = lista.get(id), v = api.state.get(id);
      if (!c || !v) { vuelos.delete(id); continue; }
      f.ticks++;
      f.vy -= LANZAR_GRAVEDAD * dt;
      const paso = Math.hypot(f.vx, f.vy, f.vz) * dt;
      f.recorrido += paso;
      if (f.recorrido >= f.tope) { f.vx = 0; f.vz = 0; f.tope = Infinity; } // hit a wall: straight down from here
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const fuera = Math.abs(f.x) >= LIMITE_M || Math.abs(f.z) >= LIMITE_M;
      if (f.y <= f.suelo || fuera || f.ticks >= LANZAR_VUELO_MAX_S * TICK_HZ) {
        vuelos.delete(id);
        poner(id, c, v, f.x, f.suelo, f.z, c.radio ?? 2);
        const metros = Math.min(255, Math.round(Math.hypot(f.x - f.ox, f.z - f.oz)));
        const texto = cortar(`${c.nombre} cae a ${metros} m`, 120);
        api.emit("aterriza", { cosa: id, nombre: c.nombre, metros, texto }, { near: { x: f.x, z: f.z }, radius: CERCA_M });
        api.log(`[cogibles] ${texto}`);
      } else poner(id, c, v, f.x, f.y, f.z, 0);
    }
  });
  api.onLeave((e) => { for (const id of llevaDe(e)) soltar(e, id, false); });
  // the chat (any device with a keyboard, VR included): /soltar
  api.listen("chat", "orden", (m) => {
    const texto = String(m.texto ?? "").trim().toLowerCase();
    if (texto !== "soltar" && !texto.startsWith("soltar ")) return false;
    const e = Number(m.quien), mias = llevaDe(e);
    if (!mias.length) api.rechazar(e, "No llevas nada."); else soltar(e, mias.at(-1)!, true);
    return true;
  });
}, enMundo));

export default crearCogibles();
