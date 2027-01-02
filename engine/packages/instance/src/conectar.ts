// A connection arriving: its avatar, its welcome, its frame budget and, message by message, what it may do where it stands.
// The order of the checks is the gate: door, visit by link, conditions.
import { fx, rollWindow } from "../../core/src/index.ts";
import { spawnAvatar, groundHeight, BTN_RUN, BTN_REPTAR } from "../../sim/src/index.ts";
import type { SimState } from "../../sim/src/index.ts";
import {
  MSG, decodeLatido, decodeInput, encodePong, decodeTime, encodeWelcome, decodeReport,
  decodeIdentityRequest, decodePase, encodeCondiciones, decodeAceptar,
} from "../../net/src/index.ts";
import type { Transport } from "../../net/src/index.ts";
import type { ServerRuntime } from "../../feature/src/index.ts";
import type { Conn } from "./conexion.ts";
import { descartar } from "./cola.ts";
import type { Condiciones } from "./condiciones.ts";
import type { InstanceOptions } from "./opciones.ts";
import type { Pantallas } from "./pantallas.ts";
import { soltarSiHayOtraVisible } from "./pestanas.ts";
import type { PestanasContexto } from "./pestanas.ts";
import type { Puerta } from "./puerta.ts";
import type { Sitios } from "./sitios.ts";
import type { Terreno } from "./terreno.ts";
import type { Voz } from "./voz.ts";

/** What a new connection needs from its instance. The collections are the instance's own, read live. */
export type ConectarContexto = {
  readonly sim: SimState;
  readonly topes: { readonly cola: number; readonly tramasPorS: number; readonly rafaga: number }; // per connection (limits.json)
  readonly opts: InstanceOptions;
  readonly conns: readonly Conn[];
  readonly byEntity: (Conn | undefined)[];
  readonly ocultas: Set<number>;
  readonly puerta: Puerta;
  readonly condiciones: Condiciones;
  readonly sitios: Sitios;
  readonly suelo: Terreno;
  readonly features: ServerRuntime;
  readonly voz: Voz;
  readonly pantallasVivas: Pantallas;
  readonly pestanas: PestanasContexto;
  reloj(): number;
  entra(c: Conn): void;                     // straight into the world: no identity is asked
  identificar(entity: number, token: string, pase?: string): void;
  disconnect(entity: number): void;
  entradaDescartada(): void;
  inundacion(): void;
};

/** A client arrives over any transport: spawn its avatar (in the world's spawn area, if it has one), say welcome, listen. */
export function conectar(ctx: ConectarContexto, t: Transport, owner: number, anfitrion: string | undefined, enlace: readonly string[] | undefined, reanuda: boolean): number {
  ctx.suelo.sincronizarTerreno(); // N5: the nature's hills must be in the mesh before the first avatar stands on them
  const entity = spawnAvatar(ctx.sim, owner, ctx.opts.aparicion ?? ctx.suelo.aparicionTerreno());
  const ap = ctx.opts.aparicion; if (ap && typeof ap.y === "number") ctx.sim.tf.cols.y[entity] = fx(ap.y); // an `aparicion.y` (entorno.json): arrive at that height, then fall to what is below
  else if (ctx.suelo.terreno) ctx.sim.tf.cols.y[entity] = groundHeight(ctx.sim.tf.cols.x[entity], ctx.sim.tf.cols.z[entity], ctx.sim, fx(ctx.suelo.terreno.hmax + 1)); // N5: appear ON the terrain
  const conn: Conn = { entity, transport: t, viewer: { entity, priority: new Float32Array(ctx.opts.capacity) }, queue: [], ack: 0, dropped: 0, bad: 0, fichas: ctx.topes.rafaga, fichasMs: ctx.reloj(), saltados: 0, actividad: ctx.reloj(), anfitrion, ...(reanuda ? { reanuda } : {}), ...(enlace?.length ? { enlace, visible: [] } : {}) };
  if (conn.enlace) ctx.ocultas.add(entity);
  // A transport may deliver buffered messages as soon as the listener is registered.
  const espera = ctx.opts.exigirIdentidad === true && !!ctx.opts.identitySign;
  if (espera) ctx.puerta.retener(entity, conn, ctx.reloj());
  else ctx.entra(conn);
  ctx.byEntity[entity] = conn;
  t.onMessage((bytes) => {
    if (ctx.byEntity[entity] !== conn) return; // disconnected, even if the id has already been reused
    if (conn.inundada || !gastarTrama(ctx, conn)) return; // A03-M8: before anything is read
    if (conn.latido) conn.latido.visto = ctx.reloj(); // anything it sends is a sign of life
    if (ctx.puerta.has(entity) && bytes[0] !== MSG.IDENTITY && bytes[0] !== MSG.PASE && bytes[0] !== MSG.PING && bytes[0] !== MSG.LATIDO) return; // at the door: it can only say who it is
    if (conn.enlace && (bytes[0] === MSG.INPUT || bytes[0] === MSG.VOICE || bytes[0] === MSG.VOZ_IA || bytes[0] === MSG.CORTAR_IA || bytes[0] === MSG.PANTALLA)) { conn.bad++; return; } // a visit does not walk and does not talk aloud
    if (bytes[0] === MSG.INPUT && (bytes.length === 6 || bytes.length === 5)) { // 5 = from before J2 (no buttons)
      const entrada = decodeInput(bytes);
      if (entrada.mx !== 0 || entrada.mz !== 0 || (entrada.buttons & ~(BTN_RUN | BTN_REPTAR)) !== 0) conn.actividad = ctx.reloj(); // H1: a neutral input (nothing pressed), a held run key or a latched crawl is not a person; behind the gate too (they press keys while they read)
      if (ctx.condiciones.cerrada(conn)) { ctx.condiciones.puertaStats.entradas++; return; } // condiciones/c2: frozen where it arrived until it accepts
      conn.queue.push(entrada);
      if (conn.queue.length > ctx.topes.cola) { descartar(conn.queue); conn.dropped++; ctx.entradaDescartada(); } // faster-than-tick senders lose inputs (the total outlives the connection: /metrics)
    } else if (bytes[0] === MSG.LATIDO) { // t_9cb3f636: the page's heartbeat (and whether it is in a background tab)
      const l = decodeLatido(bytes);
      if (l) { const iba = conn.latido?.oculta === true; conn.latido = { visto: ctx.reloj(), oculta: l.oculta }; if (l.activo) conn.actividad = ctx.reloj(); if (l.oculta && !iba) soltarSiHayOtraVisible(ctx.pestanas, conn); } else conn.bad++; // H1: `activo` = the page saw a real gesture since its last beat
    } else if (bytes[0] === MSG.PING && bytes.length === 5) {
      t.send(encodePong(decodeTime(bytes)), true);
    } else if (bytes[0] === MSG.FEATURE && ctx.features.active) {
      if (ctx.condiciones.cerrada(conn)) { ctx.condiciones.puertaStats.funciones++; return; } // condiciones/c2: chat, build, every game action: ignored (not «bad»)
      if (conn.enlace && !conn.enlace.includes(ctx.features.funcionDe(bytes) ?? "")) { conn.bad++; return; } // a visit may only play the game it came for
      if (!ctx.features.receive(entity, bytes)) conn.bad++;
    } else if (bytes[0] === MSG.IDENTITY && ctx.opts.identitySign) {
      const token = conn.who ? null : decodeIdentityRequest(bytes); // once per connection
      if (token === null) { conn.bad++; return; }
      const pase = conn.pase; conn.pase = undefined; // the pass (if the page sent one first) is used once, here
      ctx.identificar(entity, token, pase);
    } else if (bytes[0] === MSG.PASE && conn.who?.ia && ctx.opts.renovarPase) { // an AI renews its pass in mid-session
      const nuevo = decodePase(bytes), why = nuevo === null ? "mal formado" : ctx.opts.renovarPase(entity, nuevo);
      if (why !== null) { conn.bad++; ctx.opts.log?.(`[pase] renovación rechazada para ${conn.who.id}: ${why}`); }
    } else if (bytes[0] === MSG.PASE) { // H3b: before IDENTITY, once. Refused (counted, never thrown, connection kept) when late, repeated or malformed
      const pase = conn.who || conn.pase !== undefined ? null : decodePase(bytes);
      if (pase === null) conn.bad++;
      else if (ctx.opts.identitySign && ctx.opts.credencial) conn.pase = pase; // a world that takes no passes ignores it (the person enters as a guest)
    } else if (bytes[0] === MSG.VOICE) {
      if (ctx.condiciones.cerrada(conn)) { ctx.condiciones.puertaStats.voz++; return; } // condiciones/c2: nothing of its microphone is relayed
      const sinVoz = typeof ctx.opts.sinVoz === "function" ? ctx.opts.sinVoz() : ctx.opts.sinVoz;
      if (!sinVoz) ctx.voz.relayVoice(conn, bytes);
    } else if (bytes[0] === MSG.VOZ_IA) { // consola-ia story 3: a person's voice clip for the AI whose bubble they are in (and that AI's line back)
      if (ctx.condiciones.cerrada(conn)) { ctx.condiciones.puertaStats.voz++; return; } // condiciones/c2: behind the gate nothing of it is relayed
      ctx.voz.vozIA(conn, bytes);
    } else if (bytes[0] === MSG.CORTAR_IA) { // consola-ia story 5: a person cuts the AI whose bubble they are in
      if (ctx.condiciones.cerrada(conn)) { ctx.condiciones.puertaStats.voz++; return; }
      ctx.voz.cortarIA(conn, bytes);
    } else if (bytes[0] === MSG.PANTALLA) { // M18 trozo 3: a piece of the screen this person shows (or its start / stop); the rules are pantallas.ts
      if (ctx.condiciones.cerrada(conn)) { ctx.condiciones.puertaStats.voz++; return; } // condiciones/c2: behind the gate nothing of it is relayed
      if (!ctx.pantallasVivas.recibir(entity, bytes, ctx.sim.tick)) conn.bad++;
    } else if (bytes[0] === MSG.CONDICIONES && ctx.opts.condiciones) { // condiciones/c2: «send me the conditions» (one byte), asked at any time
      if (bytes.length !== 1) conn.bad++;
      else t.send(encodeCondiciones(ctx.condiciones.estadoDe(conn, true)), true);
    } else if (bytes[0] === MSG.ACEPTAR && ctx.opts.condiciones) { // condiciones/c2: what this person accepts; needs to be identified (it is kept by who)
      const a = decodeAceptar(bytes), now = ctx.sim.tick, w = rollWindow((conn.acepta ??= { desde: now, n: 0 }), now); // per second: a store write each, so a cap
      if (!a || !conn.who || conn.who.ia || ++w.n > 5) { conn.bad++; ctx.condiciones.puertaStats.malas++; return; }
      ctx.condiciones.puertaStats.aceptaciones++;
      t.send(encodeCondiciones(ctx.opts.condiciones.aceptar(conn.who, a)), true);
      if (conn.leyendo && !ctx.condiciones.cerrada(conn)) ctx.condiciones.avisarLeyendo(conn, false); // condiciones/c5: the bubble bursts for everybody
    } else if (bytes[0] === MSG.REPORT) {
      const r = decodeReport(bytes);
      if (!r) conn.bad++; else ctx.opts.onReport?.(entity, r); // no listener (tests, bots): ignored
    } else conn.bad++; // unknown or malformed: counted, never thrown
  });
  ctx.sitios.estrenar(entity); // D-045: where you appear is safe (if it is over the world's minimum)
  const ref = ctx.opts.reference ?? { seed: 0, ticks: 0, n: 0, hash: 0 };
  t.send(encodeWelcome({ entity, tick: ctx.sim.tick, x: ctx.sim.tf.cols.x[entity], z: ctx.sim.tf.cols.z[entity], ref }), true);
  if (!espera) ctx.puerta.unir(conn);
  return entity;
}

/** A03-M8: the frame budget of one connection; spent = it is cut (nothing else it sends is read). */
function gastarTrama(ctx: ConectarContexto, c: Conn): boolean {
  const ahora = ctx.reloj();
  c.fichas = Math.min(ctx.topes.rafaga, c.fichas + Math.max(0, ahora - c.fichasMs) * ctx.topes.tramasPorS / 1000);
  c.fichasMs = ahora;
  if (c.fichas >= 1) { c.fichas--; return true; }
  c.inundada = true; ctx.inundacion();
  ctx.opts.log?.(`[red] ${c.entity}: inundación (más de ${ctx.topes.tramasPorS} tramas/s sostenidas), se corta`);
  if (ctx.opts.inunda) ctx.opts.inunda(c.entity); else ctx.disconnect(c.entity);
  return false;
}
