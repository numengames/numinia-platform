// The instance's contract: its options, the types it hands out, the tunable limits of the loop and the fingerprint of the
// world's mesh. No state.
import type { SpawnArea, Bvh } from "../../sim/src/index.ts";
import type { Aceptacion, CondicionesMensaje, Welcome } from "../../net/src/index.ts";
import type { BienFirmable, FeatureStorage, ReciboLeido, ServerPart } from "../../feature/src/index.ts";
import type { Who } from "./identidad.ts";

/** t_9cb3f636: a mark of «put there on purpose» rides in this many ticks of snapshots (0.25 s at 20 Hz: two or three snapshots). */
export const SALTO_TICKS = 5;
/** BP1: a connection with more than this many bytes waiting in its socket's send buffer (`Transport.buffered()`) gets no snapshot this round
 * (snapshots are unreliable and the newest wins: sending more would only queue more, in the server's memory, for a link that cannot take it).
 * limits.json: snapshot_buffer_max_bytes. */
export const SNAPSHOT_BUFFER_MAX = 64 * 1024;
/** BP1: a connection that stays over the cap this long (ms, by the instance's clock) is cut with CIERRE_LENTO (limits.json: snapshot_stall_ms). */
export const SNAPSHOT_STALL_MS = 10_000;
/** A03-M8: frame budget of one connection (token bucket, every frame counts). The most a page can send is about 520/s: 20 inputs,
 * 60 voice frames, 400 screen pieces, ping, heartbeat and feature messages; the refill is over twice that. The bucket also takes
 * the backlog that arrives at once after a network stall, plus a whole clip for an AI (334 pieces). */
export const TRAMAS_CONEXION_S = 1500;
export const TRAMAS_CONEXION_RAFAGA = 20_000;

export type InstanceOptions = {
  seed: number; capacity: number; k: number; snapshotEvery: number;
  reference?: Welcome["ref"]; // determinism probe sent to every client on join
  idioma?: string; // the world's language; only the features catalog reads it (an AI door translates)
  features?: readonly ServerPart[]; // game features (J7); none = the wire is exactly the pre-J7 one
  log?: (line: string) => void;
  sign?: (text: string) => string; // HMAC with the server's secret, for features (api.sign)
  onReport?: (entity: number, report: Record<string, unknown>) => void; // T1: how a player entered (server/sesiones.ts)
  storage?: FeatureStorage; // S4: where the features' saved state and stores live (server/datos.ts); none = memory only
  identitySign?: (text: string) => string; // I1: signs guest tokens; none = no identities (bots, bare tests)
  /** BP1: send-buffer cap per connection (bytes) above which its snapshot is skipped; default SNAPSHOT_BUFFER_MAX. */
  bufferMax?: number;
  /** BP1: how long (ms) a connection may stay over `bufferMax` before the host is asked to cut it (`lento`); default SNAPSHOT_STALL_MS. */
  atascoMs?: number;
  /** BP1: this connection never drained for `atascoMs`: close it (the host closes its socket with CIERRE_LENTO; its close removes the avatar). None = it is only skipped. */
  lento?: (entity: number) => void;
  /** A03-M8: this connection spent its frame budget: close it (the host closes its socket with CIERRE_INUNDACION). None = it is disconnected here. */
  inunda?: (entity: number) => void;
  reloj?: () => number;                    // t_9cb3f636: the clock the heartbeat is measured with (ms); default performance.now
  random?: () => number;                   // I1: randomness for new guest ids (the server passes crypto); default Math.random
  now?: () => number;                      // I1: the clock for token days; default Date.now
  puede?: (who: Who | null, accion: string, entity: number) => boolean; // H1: permissions for features (api.puede); none = nobody may
  /** H3b: a world pass came with the identity. Returns the person it names (the world checked it), or null = stay a guest
   * (the world has already told the person why). None = passes are ignored. */
  credencial?: (entity: number, pase: string, invitado: Who) => Who | null;
  /** A05-M4: this connection showed no valid token (and no pass the world takes), so it needs a NEW guest identity: may it have one? false = it
   * gets none and stays at the door: the host closes it. None = always. */
  nuevaIdentidad?: (entity: number) => boolean;
  /** ia-organizacion: a PASE that arrives AFTER identity, on the connection of an AI that entered with a pass (an organization's
   * AI lives only while its pass is valid; the bridge sends a fresh one before it ends). Returns null = renewed, or why not
   * (counted, logged, the connection kept until its own pass ends). None = a late PASE is refused as always. */
  renovarPase?: (entity: number, pase: string) => string | null;
  /** U1R: a person came back (a connection that said it is a reconnection, `connect`'s `reanuda`) and an older connection of the same identity is still here: the host
   * closes that older socket (code CIERRE_REEMPLAZO). The avatar leaves when that socket's close arrives (`disconnect`), not here. */
  reemplazar?: (entity: number) => void;
  /** Hold every connection at the door until it says who it is (IDENTITY): meanwhile it is not in `conns`, so nothing of the world reaches it,
   * nobody sees it and it cannot act (see `enPuerta`). Needs `identitySign`. Off = as before (bare tests, bots without identity). */
  exigirIdentidad?: boolean;
  /** Somebody has just come in from the door (they said who they are). */
  alEntrar?: (entity: number) => void;
  /** An AI ticket was refused: the host closes that connection (it would otherwise stay as somebody without a name). */
  billeteRechazado?: (entity: number) => void;
  activo?: (sha256: string, ext: string) => boolean; // H9: is /a/<sha256>.<ext> on this server (library or uploaded)? (api.activo)
  avatarPropio?: (sha256: string, ext: string) => string | null; // AVL2: may this uploaded file be a person's own avatar? null = yes, else why not (api.avatarPropio)
  medidas?: (sha256: string, ext: string) => { ancho: number; alto: number } | null; // U12: a picture's pixels (api.medidas)
  trazoPuntos?: (sha256: string) => number | null; // J18b: points in a stroke file (api.trazoPuntos)
  tamano?: (sha256: string, ext: string) => number | null; // a file's size in bytes (api.tamano)
  sinVoz?: boolean | (() => boolean); // U10: true = voice frames are not relayed; a function is asked at every frame (the world's /voz)
  oye?: (de: number, a: number) => boolean; // F1: may entity `a` hear entity `de`? Asked per listener and frame (a muted speaker, a personal block); none = yes
  /** M17: is this entity on stage (moderation's /escenario)? Asked per frame. Its voice goes to EVERY connected page with the
   * VOZ_ESCENARIO flag, whatever the distance. None = nobody is ever on stage. */
  escenario?: (entity: number) => boolean;
  aventura?: (carpeta: string, idioma?: string) => { fichero: string; texto: string }[]; // J5: the adventure's text files (server/aventura.ts); none = no adventure
  // P4: AI inhabitants. `sign` checks agent tickets (a secret apart from the guests'); `nombre` = the name the world
  // declares for that inhabitant id (its habitante@1 file), null = this world has no such inhabitant. None = no agents.
  agentes?: { sign: (text: string) => string; nombre: (id: string) => string | null };
  /** ADR-080: outside agents (a2 tickets, Ed25519, listed in the world's aventura/agentes/). `verificar` gets the ticket
   * and the host the connection asked for (the WebSocket's Host header; none over loopback) and answers the agent's
   * id and the name the world gives it (without « · IA»), or null. It logs its own refusals (never the ticket). */
  externos?: { verificar: (ticket: string, anfitrion: string | undefined) => { id: string; nombre: string } | null };
  /** Where new avatars appear (metres; the world's entorno@1 `aparicion`); none = the house square of 40 m around the origin. */
  aparicion?: SpawnArea | null;
  /** The world's pace (entorno@1 `movimiento`): walking and running speed in m/s. None = the house's (1.5 and 4); the page's prediction is given the same numbers by the environment state. */
  movimiento?: { andar?: number; correr?: number } | null;
  /** N10: the world's receipts for digital goods (server/recibos.ts crearRecibos); none = features get "" and refusals. */
  recibos?: { emisor: string; firmar(d: BienFirmable): string; verificar(token: string): ReciboLeido };
  /** D-045 («suelo de la muerte»): the world's `sueloMinimo` (metres; entorno.json): under it you have fallen into the void
   * and the server puts you back on your last safe spot (the one it keeps every SEGURO_CADA ticks while you stand on a
   * floor at or over that height), or on `vuelta` (a fixed point; `siempre` = always there). None = no void: nobody is
   * ever moved on their own (the reference fingerprint stands). */
  suelo?: Suelo | null;
  /** H2 historia 5/8: who may fly by default — "nadie" (default, nothing written), "constructores" (puede(e,
   * "build-in-worlds")) or "todos". A feature can still grant it to one avatar (`concederVuelo`) whatever this says. */
  vuelo?: "nadie" | "constructores" | "todos";
  /** M6 h8: builds (or refreshes) the world's collision mesh from the shared state's `malla` things, off the sim
   * tick (fetching and parsing a .glb is not a 20 Hz operation), never twice at once. It gets only the entries whose
   * value says `colision: "malla"` (`entradasMalla`), and is called again only when those change (`huellaMalla`, D2)
   * — or, after a build that `faltaAlgo()` says could not read some .glb (or a build that threw), on the next change
   * of any kind, so a file that arrives later still gets in. Returns null when there is nothing to build (no `malla`
   * thing, or none readable). None = the world never gets a mesh (`sim.mesh` stays null, same as before M6: darts,
   * fishing and walking into a `malla` wall all answer as if there is nothing there). packages/server/src/colision-mundo.ts
   * builds the real one. */
  construirMalla?: ConstruirMalla;
  /** condiciones/c2: the gate of the world's conditions of entry (server/condiciones-puerta.ts builds it). With `activa`, a
   * connection that has not accepted the current norms is frozen where it arrived and its chat, voice and every feature
   * message (build, play) are ignored — see `puertaCerrada`. None, or `activa` false = the behaviour as before. */
  condiciones?: PuertaCondiciones;
  /** MIS-248: the world's book of events (`registrar`); none = features' `api.hecho` does nothing. */
  hecho?: (tipo: string, datos?: Record<string, unknown>) => void;
};
/** condiciones/c2: what the instance needs from the conditions' gate. The rules (which points, which versions) are the server's. */
export type PuertaCondiciones = {
  /** Is the gate on? Off = nothing is refused and nothing is sent by itself. */
  activa: boolean;
  /** May this person act? True when nothing is mandatory or they accepted the current version of every layer that has a mandatory norm. */
  abierta(who: Who): boolean;
  /** The message that tells a page where it stands; `conCapas` adds the whole text (the offer). `who` null = not identified yet. */
  estado(who: Who | null, conCapas: boolean): CondicionesMensaje;
  /** Keep what this person accepts (only current versions and known data points count) and say where they stand now. */
  aceptar(who: Who, a: Aceptacion): CondicionesMensaje;
};
/** condiciones/c2: refusals made by the gate (tests, /metrics later). */
export type PuertaStats = { entradas: number; funciones: number; voz: number; aceptaciones: number; malas: number; leyendoBytes: number; empujes: number };
/** M6 h8 / D2: the world's mesh builder (InstanceOptions.construirMalla). `faltaAlgo` (optional): did the last build
 * skip a `malla` thing because its file could not be read (yet)? Then any change retries, like before D2. */
export type ConstruirMalla = ((objetos: Iterable<[string, Record<string, unknown>]>) => Promise<Bvh | null>) & { faltaAlgo?: () => boolean; sinSitio?: () => readonly string[] };
/** D2: the shared-state entries the world's mesh is made of — every one whose value says `colision: "malla"`, in
 * state order (the builder's whole input: colision-mundo.ts reads nothing else). */
export function entradasMalla(estado: Iterable<[string, Record<string, unknown>]>): [string, Record<string, unknown>][] {
  const out: [string, Record<string, unknown>][] = [];
  for (const e of estado) if (e[1].colision === "malla") out.push(e);
  return out;
}
/** D2: a fingerprint of exactly what the mesh is built from (key and whole value of each `malla` entry, in order).
 * A counter ticking, a box moving or a chat line leaves it the same: no rebuild. A `malla` thing added, removed,
 * moved, turned, rescaled or given another model changes it. */
export function huellaMalla(entradas: readonly [string, Record<string, unknown>][]): string {
  let h = "";
  for (const [k, v] of entradas) h += `${k}\u0000${JSON.stringify(v)}\u0001`;
  return h;
}
export type Suelo = { minimo: number; vuelta?: { x: number; y: number; z: number; siempre?: boolean } | null };
/** B2: the phases of Instance.tick(), in order (Instance.fasesMs): inputs in, solid boxes rebuilt (only when a feature's
 * shared state changed), the simulation step, the safe-spot pass, the features (server/metrics.ts splits it by feature),
 * the snapshots out. */
export const FASES_TICK = ["entradas", "solidos", "simulacion", "seguro", "piezas", "instantaneas"] as const;
/** D-045: how often (ticks) the last safe spot is kept: 10 = every half second. */
export const SEGURO_CADA = 10;
/** Sesión: how long the server keeps where a person was (their last safe spot, 5 min at 20 Hz) so that THEY coming back (a connection that says it is a
 * reconnection) stand there again; and how many people it remembers at once (the oldest is forgotten first). In memory only: a restart forgets it.
 * The number of people is in limits.json as session_memory_people_max. */
export const RECUERDO_TICKS = 6000;
export const RECUERDO_MAX = 1024;
/** Sesión (reinicio): the same spot, kept in the world's storage (datos/sesion.jsonl) so a restart of the server does not forget it: a person who comes back
 * within `SITIO_VALE_MS` stands where the server last had them. While connected the spot is written every `SITIO_CADA` ticks (10 s) when it moved at
 * least `SITIO_MIN_M` since the last write, and for everybody at once when the server is told to stop (`guardarSitios`): a crash loses at most that. */
export const SITIO_VALE_MS = 30 * 60 * 1000;
export const SITIO_CADA = 200;
export const SITIO_MIN_M = 1;
export const SITIO_FICHERO = "sesion";
/** D-045: a return the instance made (the feature `suelo` tells the page). `motivo`: caida = under the floor, pedido = asked. */
export type Vuelta = { entity: number; x: number; y: number; z: number; motivo: "caida" | "pedido" };

/** Inputs wait in a queue; the server applies exactly ONE per tick (none = that avatar does not advance: J2). limits.json: input_queue_max. */
export const MAX_QUEUE = 8;
/** After a cut the inputs arrive together and the queue stays behind. Once two or more have been left waiting for more than this many
 * ticks in a row, the ones that neither move nor do anything are thrown away, one a tick: they cost the page no pull. A moving input
 * is never thrown for being late, so the backlog clears at the player's first pause; until then MAX_QUEUE is its only cap. */
export const ATRASO_QUIETAS_TICKS = 10;
/** A02-M3B: the server said it dropped ticks (`trasParon`), so what waits in the queues belongs to time that will never run. For
 * RECUPERA_TICKS a backlog of two or more is cut to one even while moving: one input every RECUPERA_CADA ticks, so a snapshot
 * (one every two) never carries more than one correction of one step (flying too: up to 1.5 m at the house pace; A02-M3C).
 * Not while jumping or falling (each input is a step of gravity). Throwing away never applies two in a tick: nobody gets ahead. */
export const RECUPERA_TICKS = 40, RECUPERA_CADA = 4;
/** H2 historia 5: at most this many orders (api.ordenar, D-045's own volverASeguro included) go into one step; the
 * rest wait their turn, in order, next tick (1,280 orders/s: 1,000 avatars frozen at once take 16 ticks, 0.8 s). */
export const ORDENES_TICK_MAX = 64;
