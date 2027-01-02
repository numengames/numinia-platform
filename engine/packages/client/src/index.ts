// client: the browser-side netcode. No DOM and no renderer here, so it runs (and is tested) in Node.
// Own avatar: predicted with the SAME sim step the server runs, reconciled exactly on each snapshot.
// Others: drawn slightly in the past, interpolated between snapshots.
import { fx, fxToFloat } from "../../core/src/index.ts";
import { createSim, caraTrepable, bordeTrepable, setTrepar, trepablesFrom, setPads, padsFrom, setMovimiento, spawnAvatar, step, getBody, setBody, sameBody, groundHeight, actualizarSolidos, setMesh, combinarMallas, barridoMalla, PISO_SIN_SUELO, sinSueloDelEstado, pideTerrenoElEstado, discoDelEstado, setDisco, setLeyes, setAgua, aguaEn, aguaDelEstado, zonasAguaDelEstado, TICK_HZ } from "../../sim/src/index.ts";
import type { TerrenoMalla } from "../../sim/src/terreno-malla.ts";
import { crearSueloTerreno } from "./suelo-terreno.ts";
import type { ConstruirMallaCliente } from "./malla-glb.ts"; // type only: the .glb reader (and its decoder) is the PAGE's chunk, never the AI bridge's
import type { Bvh } from "../../sim/src/index.ts";
import type { Body, SimState } from "../../sim/src/index.ts";
import { MSG, decodeSnapshot, decodeWelcome, decodeTime, encodeInput, encodePing, encodeLatido, encodeReport, encodeIdentityRequest, encodePase, decodeIdentity, decodeCondiciones, decodeLeyendo, encodePedirCondiciones, encodeAceptar, seqNewer, codificarVozSubida, leerVozBajada, leerPantallaEstado, leerPantallaTramaBajada, leerPantallaPideClave, codificarPantallaEmpezar, codificarPantallaParar, trocearPantalla, codificarPantallaSonido, leerPantallaSonidoBajada, leerVozIA, trocearVozIA, codificarVozIALinea, codificarCortarIA, leerCortarIA, decodeInactivo } from "../../net/src/index.ts";
import { formatoDistinto } from "./formato-distinto.ts";
import { cubiertaDe, enCubierta, type Cubierta } from "./pasajeros.ts";
import type { FormatoDistinto } from "./formato-distinto.ts";
import type { CondicionesMensaje, PantallaEstado, PantallaSonido, PantallaTrama, Transport, VozIAMensaje, Welcome } from "../../net/src/index.ts";
import { ClientRuntime } from "../../feature/src/index.ts";
import type { ClientPart, ViewHooks } from "../../feature/src/index.ts";

export const INTERP_TICKS = 3;   // draw others 150 ms in the past (1.5 snapshot intervals at 10 Hz)
export const FORGET_TICKS = 40;  // drop a remote not heard of for 2 s
/** Snapshots behind the clock by more than the interpolation delay for this long = the server dropped ticks, not jitter. */
export const RELOJ_ATRASADO_MS = 500;
/** No snapshot for this long = the link stalled (they come every 100 ms at 20 Hz). */
const STALL_MS = 150;
const MAX_SAMPLES = 16;
/** A correction up to this far (0.5 m) moves the whole drawn stride; a longer one (a teleport, a deck that was gone) snaps. */
const CORRECCION_CORTA = fx(0.5);

type Sample = { tick: number; x: number; y: number; z: number; postura: number; cubierta?: Cubierta };

/** Port the instance server listens on when you run it locally (npm run server). */
export const DEV_SERVER_PORT = 8790;

/** This machine, by its exact names: `127.example.com` or `localhost.example.com` are somebody else's. */
const enEstaMaquina = (hostname: string): boolean => hostname === "localhost" || hostname === "[::1]" || hostname === "::1" || /^127\.\d+\.\d+\.\d+$/.test(hostname);

/**
 * The server asked for with `?server=`, or null when the page must not obey it. Whoever writes the link chooses that address, and the page
 * hands its server the credential it keeps (the owner's too): so only the page's own origin, or both ends on this machine (any port).
 */
function servidorPedido(loc: { protocol: string; hostname: string; host: string; search: string }): string | null {
  const pedido = new URLSearchParams(loc.search).get("server");
  if (!pedido) return null;
  let u: URL;
  try { u = new URL(pedido); } catch { return null; }
  if ((u.protocol !== "ws:" && u.protocol !== "wss:") || u.username || u.password) return null;
  const propio = u.host === loc.host && u.protocol === (loc.protocol === "https:" ? "wss:" : "ws:");
  return propio || (enEstaMaquina(loc.hostname) && enEstaMaquina(u.hostname)) ? u.href : null;
}

/**
 * Where the page finds its instance server, given where the page was loaded from.
 * - `?server=ws://…` in the page address wins only for the page's own origin, or when page and server are both on this
 *   machine (development, browser checks); any other address is ignored (`servidorPedido`).
 * - A built page (`mismoOrigen`: vite's production build, served by Caddy or by the engine itself) → the same origin,
 *   path `/ws` — also on localhost (a world in a container or from arrancar.sh, on any port).
 * - The dev page on this machine (localhost, 127.x, ::1) → `ws://<host>:8790` (the dev server, no proxy).
 * - Anywhere else → the same origin, path `/ws` (`wss://` when the page is https). This is how a
 *   deployed server works: Caddy serves the page and passes `/ws` to the instance (deploy/).
 */
export function serverUrl(loc: { protocol: string; hostname: string; host: string; search: string }, mismoOrigen = false): string {
  const pedido = servidorPedido(loc);
  if (pedido) return pedido;
  const h = loc.hostname;
  if (!mismoOrigen && enEstaMaquina(h)) return `ws://${h}:${DEV_SERVER_PORT}`;
  return `${loc.protocol === "https:" ? "wss" : "ws"}://${loc.host}/ws`;
}

/** I1: where the page keeps its guest token between visits (the browser passes localStorage; tests a variable). */
export type GuestKeeper = { load(): string | null; save(token: string): void };

/** H3b: the world pass from the address (`#pass=<token>`), taken out of it. Returns the token (or null: none, or not shaped like a pass)
 * and always removes the `pass` parameter from the address bar so it is not kept in history, bookmarks or shared by accident. */
export function tomarPaseDeLaDireccion(loc: { hash: string; pathname: string; search: string }, hist: { state: unknown; replaceState(state: unknown, title: string, url: string): void }): string | null {
  if (!loc.hash.includes("pass=")) return null;
  const params = new URLSearchParams(loc.hash.replace(/^#/, ""));
  const raw = params.get("pass");
  if (raw === null) return null;
  params.delete("pass");
  const rest = params.toString();
  try { hist.replaceState(hist.state, "", loc.pathname + loc.search + (rest ? `#${rest}` : "")); } catch { /* no history API: the token stays in the bar, but is still sent */ }
  return encodePase(raw) ? raw : null;
}

export class ClientSession {
  readonly t: Transport;
  entity = -1;
  welcome: Welcome | null = null;
  /** J2b: set when the server's WELCOME carries another wire format than this page speaks. The session then never joins (`entity` stays -1,
   * nothing is sent, nothing else is read): the page shows «the world was updated: reload» (apps/plaza/formato-distinto.ts). */
  formatoDistinto: FormatoDistinto | null = null;
  onFormatoDistinto: ((f: FormatoDistinto) => void) | null = null;
  private seq = 0;
  private pending: { seq: number; mx: number; mz: number; buttons: number }[] = [];
  private readonly local: SimState;         // a one-avatar sim used only for prediction
  private prev: Body = { x: 0, y: 0, z: 0, vy: 0, air: 0, buf: 0 }; // predicted state one client tick ago (fixed point)
  private cur: Body = this.prev;            // predicted state now (fixed point); J2: height and vertical state too
  private remotes = new Map<number, { samples: Sample[]; lastTick: number; salto?: number }>();
  private offset = 0;                       // server tick minus local tick clock
  private hasClock = false;
  private atrasadoDesde: number | null = null; // since when every snapshot has been well behind the clock
  /** t_9cb3f636: when the last message from the server arrived (performance.now): the page's silence detector reads it. */
  oidoEn = nowMs();
  private snapshotEn = 0;                   // when the last snapshot arrived (the page's clock)
  stats = { snapshots: 0, corrections: 0, rttMs: -1, visible: 0, lastServerTick: 0 };
  /** Game features (J7): their client parts, the server's catalog, their recent events. */
  readonly features: ClientRuntime;
  private solidsVersion = -1; // U10: the solid boxes follow the shared state
  private terreno: TerrenoMalla | null = null; // N5: the hills of naturaleza.json, built from the same alturaEn as the server's mesh
  private sinSuelo = false; // entorno `suelo: "ninguno"`: no flat floor under the world (the server's `Instance.sinSuelo`)
  private suelo: ReturnType<typeof crearSueloTerreno> | null = null; // the ground the view measures «in the air» and «buried» against (null = flat world)
  private terrenoMod: typeof import("../../sim/src/terreno-malla.ts") | null = null;
  // M6 h9: the world's GLB mesh (colision: "malla"), built from the same files as the server's, so the replay in `reconcile` stands on it
  private mallaGlb: Bvh | null = null;
  private mallaHuella = "";
  private mallaBuilding = false;
  private mallaReintentar = false;
  private readonly construirGlb?: ConstruirMallaCliente;
  /** The GLB mesh and the terrain are ONE tree for the local sim, like `Instance.aplicarMalla`. */
  private aplicarMalla(): void {
    setMesh(this.local, combinarMallas(this.mallaGlb, this.terreno?.bvh ?? null), this.terreno || this.sinSuelo ? PISO_SIN_SUELO : 0);
    // «in the air» is measured against the real floor: a world whose floor is only a collision GLB (no hills) has one too
    const bvh = this.terreno?.bvh ?? this.mallaGlb;
    this.suelo = bvh ? crearSueloTerreno(this.local, bvh) : null;
  }
  /** M6 h9: follows the shared state's `malla` things; rebuilds off the tick (async: a fetch and a parse) only when what the mesh is made of changed. */
  private sincronizarMalla(): void {
    if (!this.construirGlb || this.mallaBuilding) return; // one build in flight; `finally` looks again if the state moved on
    const entradas: [string, Record<string, unknown>][] = [];
    for (const e of this.features.allState() as Iterable<[string, Record<string, unknown>]>) if (e[1] && typeof e[1] === "object" && e[1].colision === "malla") entradas.push(e);
    let huella = ""; for (const [k, v] of entradas) huella += `${k}\u0000${JSON.stringify(v)}\u0001`;
    if (huella === this.mallaHuella && !this.mallaReintentar) return;
    this.mallaHuella = huella; this.mallaReintentar = false; this.mallaBuilding = true;
    void this.construirGlb(entradas)
      .then((r) => { this.mallaGlb = r.mesh; this.mallaReintentar = r.falta; this.aplicarMalla(); })
      .catch(() => { this.mallaReintentar = true; })
      .finally(() => { this.mallaBuilding = false; const r = this.mallaReintentar; this.mallaReintentar = false; this.sincronizarMalla(); this.mallaReintentar = this.mallaReintentar || r; });
  }
  /** N5: follows the shared state's «naturaleza:mundo» like the server does (same function, same numbers → same triangles), so the
   * prediction walks over the same hills. The terrain code (noise, mesh) is a separate chunk of the page, asked for only the first time
   * a world says it has nature: a world without naturaleza.json never downloads it and its flat path is untouched. */
  private sincronizarSuelo(): void {
    const sin = sinSueloDelEstado(this.features.allState());
    if (sin !== this.sinSuelo) { this.sinSuelo = sin; this.aplicarMalla(); }
    setDisco(this.local, discoDelEstado(this.features.allState())); // entorno `suelo.forma: "disco"`: the same round floor as the server's
    setLeyes(this.local, this.features.allState());
    setAgua(this.local, aguaDelEstado(this.features.allState()), zonasAguaDelEstado(this.features.allState())); // entorno `agua`: the same water in the same zones, or none
  }
  private sincronizarTerreno(): void {
    const pide = pideTerrenoElEstado(this.features.allState() as Iterable<[string, Record<string, unknown>]>);
    if (!pide && !this.terreno) return;
    if (!this.terrenoMod) { void import("../../sim/src/terreno-malla.ts").then((m) => { this.terrenoMod = m; this.sincronizarTerreno(); }, () => {}); return; }
    const M = this.terrenoMod, m = M.terrenoDelEstado(this.features.allState());
    const clave = m ? M.claveTerreno(m) : null;
    if (clave === (this.terreno?.clave ?? null)) return;
    this.terreno = m ? M.terrenoMalla(m) : null;
    this.aplicarMalla(); // also rebuilds `suelo` from the terrain (or, with none, from the GLB mesh)
    if (this.terreno) { // the body that was standing at the flat ground height now stands on the hill
      const b = getBody(this.local, 0), g = groundHeight(b.x, b.z, this.local, this.terreno.hmax * 65536 + 65536);
      if (b.y < g) { this.setLocal({ ...b, y: g, vy: 0 }); this.prev = this.cur; }
    }
  }

  /** I1: who the server says you are (guest id + name); null until it answers, or when no keeper was given. */
  who: { id: string; nombre: string } | null = null;
  private readonly keeper?: GuestKeeper;
  private readonly pase: string | null; // H3b: numinia.com's world pass, sent before IDENTITY on each join (U1R: a reconnection brings it again, so the person comes back as themselves)

  constructor(t: Transport, opts: { features?: readonly ClientPart[]; view?: ViewHooks; identity?: GuestKeeper; pase?: string | null; construirGlb?: ConstruirMallaCliente; /** The English notices (feature/src/avisos-en.ts): only a page that reads `Announcement.en` passes them. */ avisosEn?: Readonly<Record<string, string>> } = {}) {
    this.t = t;
    this.construirGlb = opts.construirGlb;
    this.keeper = opts.identity;
    this.pase = opts.pase ?? null;
    this.local = createSim(1, 0);
    spawnAvatar(this.local, 0);
    this.features = new ClientRuntime(opts.features ?? [], { send: (b) => this.t.send(b, true), self: () => this.entity, view: opts.view, avisosEn: opts.avisosEn });
    t.onMessage((bytes) => { const now = nowMs(); this.oidoEn = now; this.handle(bytes, now); });
  }

  /** U1R: the socket is gone and the page is trying to make another: stop predicting and sending (the world stays drawn as it was). The next WELCOME starts over. */
  desconectar(): void { this.entity = -1; this.pending = []; }

  /** U1R: a WELCOME arrived on a session that had joined before. The new connection has a new entity, a new input sequence and its own full state coming:
   * forget the old world's bookkeeping (others, unacked inputs, who was reading the norms, the mirrored shared state). `who` and the clock are kept/re-read. */
  private volverAUnirse(): void {
    this.remotes.clear(); this.pending = []; this.seq = 0; this.solidsVersion = -1;
    for (const e of [...this.leyendo]) { this.leyendo.delete(e); this.onLeyendo?.(e, false); }
    this.condiciones = null;
    this.features.reiniciar();
  }

  /** One client tick (20 Hz): send the input and predict its effect immediately. `buttons`: BTN_JUMP (a press since
   * the previous tick: latch taps in the page so none is lost between two ticks) | BTN_RUN (held). */
  tick(mx: number, mz: number, buttons = 0): void {
    if (this.entity < 0) return;
    this.seq = (this.seq + 1) & 0xffff;
    this.t.send(encodeInput(this.seq, mx, mz, buttons), false);
    this.pending.push({ seq: this.seq, mx, mz, buttons });
    if (this.pending.length > 64) this.pending.shift();
    this.prev = this.cur;
    this.syncGeometry();
    step(this.local, new Int32Array([0, mx, mz, buttons]));
    this.cur = getBody(this.local, 0);
  }

  private syncGeometry(): void {
    if (this.features.stateVersion === this.solidsVersion) return;
    this.solidsVersion = this.features.stateVersion;
    this.movimiento(this.features.stateOf("entorno").get("zona"));
    const { x, y, z } = this.local.tf.cols;
    const x0 = x[0], y0 = y[0], z0 = z[0];
    actualizarSolidos(this.local, this.features.allState());
    // Both endpoints of the stride belong in the new deck frame. Only the
    // displacement accepted by the shared simulation counts as transport.
    const dx = x[0] - x0, dy = y[0] - y0, dz = z[0] - z0;
    if (dx || dy || dz) {
      const p = this.prev;
      this.prev = { ...p, x: p.x + dx, y: p.y + dy, z: p.z + dz };
      this.cur = getBody(this.local, 0);
    }
    setTrepar(this.local, trepablesFrom(this.features.allState()));
    setPads(this.local, padsFrom(this.features.allState())?.pads ?? null);
    this.sincronizarSuelo(); this.sincronizarTerreno(); this.sincronizarMalla();
  }

  ping(now = nowMs()): void { this.t.send(encodePing(now >>> 0), true); }
  /** t_9cb3f636: the heartbeat (the page calls it every LATIDO_MS, `oculta` = in a background tab): the server notes a dead connection in
   * under two seconds instead of waiting for the network's timeout. Sent over the reliable channel; only after joining. */
  latido(oculta = false, activo = false): void { if (this.entity >= 0) this.t.send(encodeLatido(oculta, activo), true); } // H1: `activo` = the page saw a real gesture since the last beat (inactivity.ts of the page)
  /** H1: the server says THIS session closes in `segundos` unless the person acts (a number), or that it no longer does (null: they acted). */
  onInactivo: ((segundos: number | null) => void) | null = null;

  /** T1: tell the server how this player entered / how it is going. false if not joined yet or too big. */
  report(r: Record<string, unknown>): boolean {
    if (this.entity < 0) return false;
    const bytes = encodeReport(r);
    if (!bytes) return false;
    this.t.send(bytes, true);
    return true;
  }

  /** condiciones/c2: the last CONDICIONES the server sent (the offer with the text, or where you stand after ACEPTAR); the bubble (c3) reads it.
   * `capas` is kept from the last message that had them. null until the server sends one (a gate that is off sends nothing by itself). */
  condiciones: CondicionesMensaje | null = null;
  onCondiciones: ((m: CondicionesMensaje) => void) | null = null;
  /** condiciones/c2: ask the server for the conditions and where you stand (answered at any time, gate on or off). */
  pedirCondiciones(): boolean { if (this.entity < 0) return false; this.t.send(encodePedirCondiciones(), true); return true; }
  /** condiciones/c2: accept: `versiones` = layer -> the version you read, `datos` = the ids of the data points you ticked (none = refuse them all;
   * refusing data never keeps you out). The server answers with CONDICIONES (`abierta` says whether you may now move and talk). false if it does not fit. */
  aceptar(versiones: Record<string, string>, datos: string[] = []): boolean {
    const b = this.entity >= 0 ? encodeAceptar({ versiones, datos }) : null;
    if (!b) return false;
    this.t.send(b, true);
    return true;
  }

  /** condiciones/c5: the people who are still reading the world's norms (entity numbers; never yourself). The page draws each one it can see inside a
   * bubble. The server sends it only when someone starts/stops reading (and once, as a list, when you connect): a world with the gate off never does. */
  readonly leyendo = new Set<number>();
  /** condiciones/c5: someone started (`true`) or stopped (`false`: accepted, or left) reading the norms. */
  onLeyendo: ((entidad: number, leyendo: boolean) => void) | null = null;

  /** U10: someone near spoke (a frame of their microphone). The page plays it (apps/plaza/voz.ts). M17: `escenario` = a stage
   * voice, for everyone, unpanned. */
  onVoice: ((v: { codec: number; escenario: boolean; seq: number; entidad: number; trama: Uint8Array }) => void) | null = null;
  /** consola-ia story 3: a piece of a voice clip somebody sent to THIS AI (`entidad` = who), or a line the AI/the world answers to your own clip
   * (`entidad` = the AI, `codigo` < 16 its words, >= 16 the world's refusal). A page uses the second kind; a bridge, the first. */
  onVozIA: ((m: VozIAMensaje) => void) | null = null;
  /** consola-ia story 3: send a whole voice clip (µ-law 16 kHz mono frames, at most 20 s) for the AI `ia`, whose bubble you are in. The server hands it to that AI alone and keeps nothing.
   * false when not joined or the clip is empty / too long. */
  sendVozIA(ia: number, tramas: readonly Uint8Array[]): boolean {
    if (this.entity < 0) return false;
    const piezas = trocearVozIA(ia, tramas);
    if (!piezas) return false;
    for (const p of piezas) this.t.send(p, true);
    return true;
  }
  /** consola-ia story 3 (a bridge): tell the person `quien` what you made of their clip (`codigo` 0..3, see net/voz-ia.ts; `texto` for «understood»). */
  responderVozIA(quien: number, codigo: number, texto = ""): boolean {
    if (this.entity < 0) return false;
    const b = codificarVozIALinea(codigo, quien, texto);
    if (!b) return false;
    this.t.send(b, true);
    return true;
  }
  /** consola-ia story 5 (a bridge): somebody inside your bubble cut you (`quien` = that person): stop talking, and tell your brain. */
  onCortarIA: ((quien: number) => void) | null = null;
  /** consola-ia story 5: cut the AI `ia`, whose bubble you are in (it stops speaking; the world tells it alone). false when not joined. The server drops it when you are not inside that bubble. */
  sendCortarIA(ia: number): boolean {
    if (this.entity < 0) return false;
    const b = codificarCortarIA(ia);
    if (!b) return false;
    this.t.send(b, true);
    return true;
  }
  private vozSeq = 0;
  /** U10: send one compressed frame of your microphone; the server passes it to who is near. false if not joined. */
  sendVoice(codec: number, trama: Uint8Array): boolean {
    if (this.entity < 0) return false;
    const b = codificarVozSubida(codec, (this.vozSeq = (this.vozSeq + 1) & 0xffff), trama);
    if (!b) return false;
    this.t.send(b, false);
    return true;
  }

  // ---- M18 trozo 3: a shared screen on the world's video screens (net/pantalla.ts). The page's lazy chunk (apps/plaza/pantalla-red.ts) listens. ----
  /** The state of a share within reach (live, ended, refused). Yours too: the answer to `pantallaEmpezar`. */
  onPantallaEstado: ((e: PantallaEstado) => void) | null = null;
  /** A piece of a frame of the share you are watching. */
  onPantallaTrama: ((t: PantallaTrama & { id: number }) => void) | null = null;
  /** The server asks YOUR page (the sharer) for a key frame now. */
  onPantallaClave: ((id: number) => void) | null = null;
  /** Ask to show your screen on the video screen `key` (the server answers with a state: live, or why not). */
  pantallaEmpezar(key: string, codec: number, ancho: number, alto: number): boolean {
    const b = this.entity < 0 ? null : codificarPantallaEmpezar({ codec, ancho, alto, key });
    if (!b) return false;
    this.t.send(b, true); return true;
  }
  /** Stop your share (no key), or — with the right to — the one on `key`. */
  pantallaParar(key = ""): boolean {
    const b = this.entity < 0 ? null : codificarPantallaParar(key);
    if (!b) return false;
    this.t.send(b, true); return true;
  }
  /** Send one encoded frame, cut into pieces (in order). False when it cannot go (not joined, empty, too big). */
  pantallaTrama(seq: number, clave: boolean, ts: number, frame: Uint8Array): boolean {
    const piezas = this.entity < 0 ? null : trocearPantalla(seq & 0xffff, clave, ts, frame);
    if (!piezas) return false;
    for (const p of piezas) this.t.send(p, false);
    return true;
  }
  /** A packet of the sound of the share you are watching. */
  onPantallaSonido: ((s: PantallaSonido & { id: number }) => void) | null = null;
  /** Send one Opus packet of your share's sound. False when it cannot go (not joined, empty, too big). */
  pantallaSonido(seq: number, canales: number, ts: number, datos: Uint8Array): boolean {
    const b = this.entity < 0 ? null : codificarPantallaSonido({ seq: seq & 0xffff, canales, ts, datos });
    if (!b) return false;
    this.t.send(b, false); return true;
  }
  /** Bytes waiting to leave this page (0 when the transport cannot say): the sharer drops frames instead of growing a queue. */
  enviadoPendiente(): number { return this.t.buffered?.() ?? 0; }

  handle(bytes: Uint8Array, now: number): void {
    const type = bytes[0];
    if (this.formatoDistinto) return; // J2b: a world in another format: what it says cannot be read
    if (type === MSG.VOICE) { const v = leerVozBajada(bytes); if (v) this.onVoice?.(v); return; }
    if (type === MSG.VOZ_IA) { const v = leerVozIA(bytes); if (v) this.onVozIA?.(v); return; }
    if (type === MSG.CORTAR_IA) { const v = leerCortarIA(bytes); if (v) this.onCortarIA?.(v.entidad); return; }
    if (type === MSG.PANTALLA) {
      if (bytes[1] === 5) { const t = leerPantallaTramaBajada(bytes); if (t) this.onPantallaTrama?.(t); }
      else if (bytes[1] === 8) { const s = leerPantallaSonidoBajada(bytes); if (s) this.onPantallaSonido?.(s); }
      else if (bytes[1] === 4) { const e = leerPantallaEstado(bytes); if (e) this.onPantallaEstado?.(e); }
      else if (bytes[1] === 6) { const id = leerPantallaPideClave(bytes); if (id !== null) this.onPantallaClave?.(id); }
      return;
    }
    if (type === MSG.INACTIVO) { const m = decodeInactivo(bytes); if (m) this.onInactivo?.("segundos" in m ? m.segundos : null); return; } // H1: this session is about to close for inactivity, or no longer is
    if (type === MSG.LEYENDO) { // c5
      for (const l of decodeLeyendo(bytes) ?? []) {
        if (l.entidad === this.entity) continue; // the bubble of your own gate is the page's panel, not a sphere over you
        if (l.leyendo === this.leyendo.has(l.entidad)) continue;
        if (l.leyendo) this.leyendo.add(l.entidad); else this.leyendo.delete(l.entidad);
        this.onLeyendo?.(l.entidad, l.leyendo);
      }
      return;
    }
    if (type === MSG.CONDICIONES) { // c2
      const m = decodeCondiciones(bytes);
      if (m) { this.condiciones = { ...m, capas: m.capas ?? this.condiciones?.capas }; this.onCondiciones?.(this.condiciones); }
      return;
    }
    if (type === MSG.WELCOME) {
      const w = decodeWelcome(bytes);
      const otro = formatoDistinto(w.format ?? 0); // J2b: before anything else is believed, check both speak the same format
      if (otro) { this.welcome = w; this.formatoDistinto = otro; this.onFormatoDistinto?.(otro); return; }
      if (this.welcome) this.volverAUnirse(); // U1R: a second WELCOME on the same session = the connection was lost and made again
      this.welcome = w; this.entity = w.entity;
      this.setLocal({ x: w.x, y: groundHeight(w.x, w.z), z: w.z, vy: 0, air: 0, buf: 0 }); this.prev = this.cur; // spawned standing
      this.syncClock(w.tick, now, true);
      if (this.keeper) {
        const pase = this.pase && encodePase(this.pase); // the pass goes first; a server that does not know PASE just counts it
        if (pase) this.t.send(pase, true);
        let kept: string | null = null; try { kept = this.keeper.load(); } catch { /* private mode */ } this.t.send(encodeIdentityRequest(kept ?? ""), true);
      }
    } else if (type === MSG.IDENTITY) {
      const i = decodeIdentity(bytes);
      if (i) { this.who = { id: i.id, nombre: i.nombre }; try { this.keeper?.save(i.token); } catch { /* private mode: a new guest next time */ } }
    } else if (type === MSG.SNAPSHOT) {
      const s = decodeSnapshot(bytes);
      if (!s) return;
      this.stats.snapshots++; this.stats.visible = s.others.length; this.stats.lastServerTick = s.tick;
      this.snapshotEn = now;
      this.syncClock(s.tick, now, false);
      this.modoServidor = s.modo ?? 0;
      this.reconcile(s.self, s.ack);
      // t_9cb3f636: someone was put somewhere on purpose (a teleport): forget the path up to now, so it is drawn at its new place at
      // once and not slid there from the old one. Each mark is (id, tick) and rides in a few snapshots: only a NEW one clears.
      const saltaron = s.saltos.length ? new Map(s.saltos.map((j) => [j.id, j.tick])) : null;
      for (const o of s.others) {
        let r = this.remotes.get(o.id);
        if (!r) this.remotes.set(o.id, (r = { samples: [], lastTick: s.tick }));
        const marca = saltaron?.get(o.id);
        if (marca !== undefined && marca !== r.salto) { r.salto = marca; r.samples.length = 0; }
        r.samples.push({ tick: s.tick, x: o.x, y: o.y, z: o.z, postura: o.postura ?? 0, cubierta: cubiertaDe(this.local, o.x, o.y, o.z) });
        if (r.samples.length > MAX_SAMPLES) r.samples.shift();
        r.lastTick = s.tick;
      }
    } else if (type === MSG.PONG) {
      this.stats.rttMs = ((now >>> 0) - decodeTime(bytes)) >>> 0;
    } else this.features.receive(bytes); // CATALOG, FEATURE, STATE; anything else is ignored
  }

  /** Server says what our avatar was after input `ack` (height and vertical state included); replay what it has not
   * applied yet. Any difference from what we had predicted, in any field, is a correction. */
  private reconcile(server: Body, ack: number): void {
    this.pending = this.pending.filter((p) => seqNewer(p.seq, ack));
    // Consume published box deltas before replacing the predicted body: the server already rode them.
    this.syncGeometry();
    const before = this.cur;
    this.setLocal(server);
    for (const p of this.pending) step(this.local, new Int32Array([0, p.mx, p.mz, p.buttons]));
    this.cur = getBody(this.local, 0);
    if (sameBody(this.cur, before)) return;
    this.stats.corrections++;
    // A snapshot lands between two page ticks: collapsing the stride there jumped the drawing ahead and froze it until the next tick.
    const p = this.prev, c = this.cur, dx = c.x - before.x, dy = c.y - before.y, dz = c.z - before.z;
    this.prev = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) > CORRECCION_CORTA ? c : { ...p, x: p.x + dx, y: p.y + dy, z: p.z + dz };
  }

  private setLocal(b: Body): void {
    setBody(this.local, 0, b);
    this.cur = getBody(this.local, 0);
  }

  private syncClock(serverTick: number, now: number, force: boolean): void {
    const sample = serverTick - (now * TICK_HZ) / 1000;
    // A server that drops ticks stays behind for good: smoothing would leave others drawn past the newest snapshot for seconds.
    if (force || sample >= this.offset - INTERP_TICKS) this.atrasadoDesde = null;
    else this.atrasadoDesde ??= now;
    const descarte = this.atrasadoDesde !== null && now - this.atrasadoDesde >= RELOJ_ATRASADO_MS;
    if (force || !this.hasClock || descarte || Math.abs(sample - this.offset) > 10) { this.offset = sample; this.hasClock = true; this.atrasadoDesde = null; }
    else this.offset += (sample - this.offset) * 0.05; // smooth out network jitter
  }

  serverTickNow(now = nowMs()): number { return (now * TICK_HZ) / 1000 + this.offset; }

  /** M18: the SERVER's clock in ms (its ticks since it started: the same number for everyone connected to it, within the
   * jitter of the smoothed offset), or `null` until the first snapshot gave us the offset. A video or a sound that goes by
   * this clock is at the same second in every page, whatever each computer's own clock says. */
  relojServidorMs(now = nowMs()): number | null { return this.hasClock ? (this.serverTickNow(now) * 1000) / TICK_HZ : null; }

  /** Own avatar in metres, blended between the last two client ticks (alpha in [0,1]). J2: `y` is the height of the
   * feet, `speed` the horizontal speed in m/s (≈4 walking, ≈8 running), `grounded` false while in the air. */
  selfPosition(alpha: number): { x: number; y: number; z: number; speed: number; grounded: boolean } {
    const p = this.prev, c = this.cur;
    return {
      x: fxToFloat(p.x + (c.x - p.x) * alpha), y: fxToFloat(p.y + (c.y - p.y) * alpha), z: fxToFloat(p.z + (c.z - p.z) * alpha),
      speed: Math.hypot(fxToFloat(c.x - p.x), fxToFloat(c.z - p.z)) * TICK_HZ, grounded: c.y <= groundHeight(c.x, c.z, this.local, c.y), // N1b: on a solid too
    };
  }

  /** sim 10: the body exactly as predicted now (metres, feet height) and the dash cooldown the prediction has left (applied inputs, 0 = ready;
   * the server's own count rides in each snapshot). The page hands the before and after of a dash tick to the dash feature (trail, «no room»). */
  predicho(): { x: number; y: number; z: number; imp: number } { const c = this.cur; return { x: fxToFloat(c.x), y: fxToFloat(c.y), z: fxToFloat(c.z), imp: c.imp ?? 0 }; }

  /** Frozen or seated, as the last snapshot said. */
  private modoServidor = 0;
  /** The local one-avatar sim (avatar 0) and the server's frozen/seated mode, for read-only questions (sim/porque.ts). */
  propia(): { sim: SimState; modo: number } { return { sim: this.local, modo: this.modoServidor }; }

  /** H2: is your avatar flying now (the server's mode, carried on the snapshot and predicted here)? The page reads it to turn a held Space into «climb». */
  volando(): boolean { return this.cur.vuela === 1; }

  /** sim 13: how a body is held at the moment it is drawn: MODO_REPTANDO (4, crawling), MODO_NADANDO (5, swimming) or 0. «yo» = your own, as predicted;
   * a number = somebody else, at the same delayed instant `remotePositions` places them. Asked every frame: nothing is allocated. */
  modoDe(clave: number | "yo", now = nowMs()): number {
    if (clave === "yo" || clave === this.entity) return this.cur.postura ?? 0;
    const sm = this.remotes.get(clave)?.samples, at = this.serverTickNow(now) - INTERP_TICKS;
    if (!sm?.length) return 0;
    let p = sm[0].postura;
    for (let i = 1; i < sm.length && sm[i].tick <= at; i++) p = sm[i].postura;
    return p;
  }
  /** sim 13: the height (m) of the world's water surface, the same in all its swim zones, or null in a world without water. With a point (m): null too outside every zone. */
  agua(x?: number, z?: number): number | null {
    const a = x === undefined || z === undefined ? this.local.agua : aguaEn(this.local, fx(x), fx(z));
    return a === null ? null : fxToFloat(a);
  }

  /** TRE2: the climbable face against a body drawn at (x, y, z) in Q16.16 (feet height): the unit direction into it (`sx`, `sz`), or null (also while the world has climbing off).
   * MIS-046: hanging from its edge, also `falta`, the metres left up to the top (0 = the feet are level with it). */
  caraDeTrepar(x: number, y: number, z: number): { sx: number; sz: number; falta?: number } | null {
    const c = caraTrepable(this.local, x, y, z), b = c ? null : bordeTrepable(this.local, x, y, z);
    return b ? { sx: b.sx, sz: b.sz, falta: fxToFloat(b.falta) } : c;
  }

  /** N1b: the solid boxes your prediction walks against (Q16.16, [x0 y0 z0 x1 y1 z1] each; the same as the server's).
   * The page hands them to the camera so it does not go through walls. A new array each time they change. */
  solidos(): Int32Array { return this.local.solids; }
  /** P1: how far (m) the camera's sphere of radius `r` travels from the pivot along the unit `d` before touching the world's collision mesh
   * (the GLB «malla» things and the terrain: the tree the prediction walks on), at most `max`; `l` and `u` are two unit vectors across `d`.
   * Numbers in and out, nothing allocated: the view asks every frame. No mesh yet = `max`. */
  barridoCamara = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, r: number,
    lx: number, ly: number, lz: number, ux: number, uy: number, uz: number): number =>
    barridoMalla(this.local.mesh, ox, oy, oz, dx, dy, dz, max, r, lx, ly, lz, ux, uy, uz);
  /** The world's pace: the environment state's `movAndar` / `movCorrer` (m/s, 0 or missing = the house's). The page hands it over with every
   * environment that arrives; the server's sim got the same numbers from the world's file, so the prediction stays exact. */
  movimiento(v: Record<string, unknown> | null | undefined): void {
    const a = Number(v?.movAndar), c = Number(v?.movCorrer);
    setMovimiento(this.local, Number.isFinite(a) && a > 0 ? a : null, Number.isFinite(c) && c > 0 ? c : null);
  }
  /** The world's pace the prediction (and the server) moves with, m/s: the file's `movimiento` or the house's SPEED / RUN_SPEED. */
  ritmoMundo(): { andar: number; correr: number } {
    return { andar: fxToFloat(this.local.paso) * TICK_HZ, correr: fxToFloat(this.local.pasoCorrer) * TICK_HZ };
  }
  /** The ground the simulation walks on where the world has relieve (`suelo`: mesh + boxes, `malla`: mesh alone), or null in a flat world. */
  sueloTerreno(): ReturnType<typeof crearSueloTerreno> | null { return this.suelo; }

  /** Everyone else in metres, interpolated INTERP_TICKS in the past. J2: `y` (height of the feet) and `speed`
   * (horizontal, m/s, over the snapshot interval being drawn). `sinDatos`: no snapshot covers the moment drawn AND none has arrived
   * for STALL_MS (the link stalled), so the body must not keep walking. A person merely left out of some snapshots (more than K around) is not marked. */
  remotePositions(now = nowMs()): { id: number; x: number; y: number; z: number; speed: number; sinDatos: boolean }[] {
    const est = this.serverTickNow(now), at = est - INTERP_TICKS, out = [];
    // Held only when the picture ran past the newest snapshot (half a tick of grace) AND none has arrived for a while: a server that
    // ticks slow, or a latency that just rose, leaves the picture ahead of data that IS coming; the body still moves, so must its legs
    const sinDatos = at > this.stats.lastServerTick + 0.5 && now - this.snapshotEn > STALL_MS;
    for (const [id, r] of this.remotes) {
      // Forgotten only when snapshots we RECEIVED after its last one did not list it. Judged by the wall clock alone, a stall of this page
      // (a loaded device, a long task: the snapshots wait unread in the socket) dropped every remote after 2 s and brought them back a moment
      // later, capsules and VRMs dressed again (AVA2). A dead link is the watchdog's business (vigia-servidor.ts), not this loop's.
      if (this.stats.lastServerTick > r.lastTick && est - r.lastTick > FORGET_TICKS) { this.remotes.delete(id); continue; }
      const sm = r.samples;
      let a = sm[0], b = sm[sm.length - 1];
      for (let i = 0; i < sm.length - 1; i++) if (sm[i].tick <= at && at <= sm[i + 1].tick) { a = sm[i]; b = sm[i + 1]; break; }
      const span = b.tick - a.tick;
      const k = span > 0 ? Math.min(1, Math.max(0, (at - a.tick) / span)) : 1;
      const p = enCubierta(this.local, a), q = enCubierta(this.local, b);
      // Legs follow the walking, not the ride: on one deck, the speed is the one over it.
      const [u, v] = a.cubierta && a.cubierta.clave === b.cubierta?.clave ? [a.cubierta, b.cubierta] : [a, b];
      const speed = span > 0 ? (Math.hypot(fxToFloat(v.x - u.x), fxToFloat(v.z - u.z)) * TICK_HZ) / span : 0;
      out.push({ id, x: fxToFloat(p.x + (q.x - p.x) * k), y: fxToFloat(p.y + (q.y - p.y) * k), z: fxToFloat(p.z + (q.z - p.z) * k), speed, sinDatos });
    }
    return out.sort((p, q) => p.id - q.id);
  }
}

const nowMs = (): number => performance.now();
