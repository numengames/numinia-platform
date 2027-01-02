// instance: the authoritative server loop, wired to clients through the Transport interface.
// The same code runs over in-memory loopback (tests, headless runs) and over WebSocket (server).
import { fxToFloat, fx, FX_ONE } from "../../core/src/index.ts";
import { admitePlataformas } from "../../sim/src/index.ts";
import { createSim, setTrepar, trepablesFrom, setPads, padsFrom, BTN_TREPAR, BTN_RUN, BTN_JUMP, setMovimiento, step, stateHash, actualizarSolidos, contarSolidos, SOLIDS_MAX, sitioLibre, onFloor, rayBvh, INPUT_STRIDE, ORDER_STRIDE, ORDER_PONER, ORDER_QUIETO, ORDER_EMPUJAR, ORDER_SENTAR, ORDER_VOLAR, ORDER_IMPULSO, QUIETO_MAX, IMPULSO_MAX, BOUND, Y_BOUND, MODO_SENTADO, getMotionExtra, TICK_HZ, STICK_MAX } from "../../sim/src/index.ts";
import type { SimState, Bvh } from "../../sim/src/index.ts";
import { SILENCIO_MS, SILENCIO_OCULTA_MS, buildGrid, selectVisible, encodeSnapshot, cuantizar, loopbackPair, PANTALLA_TRAMA_BAJADA, PANTALLA_SONIDO_BAJADA, encodeInactivo } from "../../net/src/index.ts";
import { Pantallas, pantallasDelEstado } from "./pantallas.ts";
import type { PantallaMundo } from "./pantallas.ts";
import type { Who } from "./identidad.ts";
import type { Conn } from "./conexion.ts";
import { Voz } from "./voz.ts";
import { Terreno } from "./terreno.ts";
export type { Who } from "./identidad.ts";
import type { Transport } from "../../net/src/index.ts";
import { ServerRuntime, AJUSTES_ESTADO, compartirDe } from "../../feature/src/index.ts";
import type { RayHit, Orden, Impulso, Mando, Trepa, Lanzamiento } from "../../feature/src/index.ts";
import { SALTO_TICKS, SNAPSHOT_BUFFER_MAX, SNAPSHOT_STALL_MS, FASES_TICK, ATRASO_QUIETAS_TICKS, RECUPERA_TICKS, RECUPERA_CADA, ORDENES_TICK_MAX, SEGURO_CADA, SITIO_CADA, RECUERDO_MAX, MAX_QUEUE, TRAMAS_CONEXION_S, TRAMAS_CONEXION_RAFAGA } from "./opciones.ts";
import type { InstanceOptions, PuertaStats, Vuelta } from "./opciones.ts";
import { quieta, descartar } from "./cola.ts";
import { Condiciones } from "./condiciones.ts";
import { conectar } from "./conectar.ts";
import type { ConectarContexto } from "./conectar.ts";
import { identificar } from "./identificar.ts";
import type { IdentificarContexto } from "./identificar.ts";
import { Puerta } from "./puerta.ts";
import { Sitios } from "./sitios.ts";
export * from "./opciones.ts";
export { Bot, HOGAR_RADIO_M } from "./bot.ts";
const SIN_IMPULSOS: Impulso[] = [];
const SIN_TREPAS: Trepa[] = [];
const SIN_LANZAMIENTOS: Lanzamiento[] = [];
/** sim 11: the sim's flat list of climbing ([entity, kind, x, y, z] in Q16.16; kind 2 = mantled) as metres. */
const trepasEnMetros = (v: readonly number[]): Trepa[] => {
  const out: Trepa[] = [];
  for (let i = 0; i + 5 <= v.length; i += 5) out.push({ entity: v[i], que: v[i + 1] === 2 ? "corona" : "sube", x: fxToFloat(v[i + 2]), y: fxToFloat(v[i + 3]), z: fxToFloat(v[i + 4]) });
  return out;
};
/** sim 10: the sim's flat list of dashes ([entity, x0, y0, z0, x1, y1, z1] in Q16.16) as metres. */
const impulsosEnMetros = (v: readonly number[]): Impulso[] => {
  const out: Impulso[] = [];
  for (let i = 0; i + 7 <= v.length; i += 7) out.push({ entity: v[i], x0: fxToFloat(v[i + 1]), y0: fxToFloat(v[i + 2]), z0: fxToFloat(v[i + 3]), x1: fxToFloat(v[i + 4]), y1: fxToFloat(v[i + 5]), z1: fxToFloat(v[i + 6]) });
  return out;
};

/** M6 h12: a ray starts this high over the feet — between standing (BODY_HEIGHT 1.7 m) and a stooped look. */
const EYE_HEIGHT = fx(1.6);

/** Why the movement numbers of an order are refused (null = they are fine). Looked at as they come, before `fx`: a huge
 * number wraps around in fixed point and would pass for a small one. */
function fueraDeRango(o: Orden): string | null {
  const ver = (verbo: string, limite: number, unidad: string, campos: Record<string, number>): string | null => {
    for (const [nombre, v] of Object.entries(campos)) {
      if (!Number.isFinite(v)) return `${verbo}: ${nombre} is not a number (${v})`;
      if (Math.abs(Math.round(v * FX_ONE)) > limite) return `${verbo}: ${nombre} = ${v} is out of range (±${fxToFloat(limite)} ${unidad})`;
    }
    return null;
  };
  const sitio = (verbo: string, p: { x: number; y: number; z: number }) => ver(verbo, BOUND, "m", { x: p.x, z: p.z }) ?? ver(verbo, Y_BOUND, "m", { y: p.y });
  if ("empujar" in o) return ver("empujar", IMPULSO_MAX, "m/s", { vx: o.empujar.vx, vy: o.empujar.vy, vz: o.empujar.vz }); // by name: a missing one is refused
  if ("poner" in o) return sitio("poner", o.poner);
  if ("sentar" in o) return sitio("sentar", o.sentar) ?? (Number.isFinite(o.sentar.rumbo ?? 0) ? null : "sentar: rumbo is not a number");
  if ("cerca" in o) return sitio("cerca", o.cerca) ?? ver("cerca", BOUND, "m", { ...Object.fromEntries((o.radios ?? []).map((r, i) => [`radios[${i}]`, r])), caida: o.caida ?? 1 });
  return null;
}


export class Instance {
  readonly sim: SimState;
  readonly opts: InstanceOptions;
  /** Connections that have not said who they are yet (`exigirIdentidad`): puerta.ts. */
  private readonly puerta: Puerta;
  private readonly condiciones: Condiciones; // the gate of the conditions of entry (condiciones.ts)
  private readonly sitios: Sitios; // safe spots and session memory (sitios.ts)
  private readonly entrada: ConectarContexto & IdentificarContexto; // what conectar.ts and identificar.ts ask of the instance
  readonly conns: Conn[] = []; // array: join order is the deterministic order
  readonly features: ServerRuntime; // game features: outside the simulation, never in the fingerprint
  private readonly byEntity: (Conn | undefined)[];
  private readonly voz: Voz; // who hears what (voz.ts)
  private readonly suelo: Terreno; // the collision ground and the void under it (terreno.ts)
  readonly vozStats: Voz["vozStats"];
  readonly vozIAStats: Voz["vozIAStats"];
  constructor(opts: InstanceOptions) {
    this.opts = opts; this.sim = createSim(opts.capacity, opts.seed);
    if (opts.movimiento) setMovimiento(this.sim, opts.movimiento.andar ?? null, opts.movimiento.correr ?? null);
    this.byEntity = new Array(opts.capacity);
    this.voz = new Voz({ sim: this.sim, opts, conns: this.conns, byEntity: this.byEntity, llena: (c) => this.llena(c) }); // before the features: they hand it the bubbles
    this.vozStats = this.voz.vozStats; this.vozIAStats = this.voz.vozIAStats;
    this.condiciones = new Condiciones({ opts, conns: this.conns, byEntity: this.byEntity });
    this.puertaStats = this.condiciones.puertaStats;
    this.puerta = new Puerta({ opts, features: () => this.features, entra: (c) => this.entra(c), enviarLectores: (c) => this.condiciones.enviarLectores(c) });
    this.sitios = new Sitios({
      sim: this.sim, opts, conns: this.conns, byEntity: this.byEntity,
      topes: { seguroCada: SEGURO_CADA, sitioCada: SITIO_CADA, recuerdoMax: RECUERDO_MAX },
      sueloEfectivo: () => this.suelo.sueloEfectivo(),
      pendiente: (e) => this.pendiente.has(e),
      devolver: (entity, d, motivo) => {
        this.ordenes.push(entity, ORDER_PONER, d.x, d.y, d.z, 0); this.pendiente.add(entity); this.marcarSalto(entity);
        this.vueltas.push({ entity, x: fxToFloat(d.x), y: fxToFloat(d.y), z: fxToFloat(d.z), motivo });
      },
      teletransportar: (e, cerca, o) => this.teletransportar(e, cerca, o),
    });
    this.suelo = new Terreno({
      sim: this.sim, opts, features: () => this.features, players: () => this.players(),
      asentar: (e, x, y, z) => { this.ordenes.push(e, ORDER_PONER, x, y, z, 0); this.pendiente.add(e); this.marcarSalto(e); },
    });
    const tf = this.sim.tf;
    this.features = new ServerRuntime(opts.features ?? [], {
      liveScreen: {
        human: e => {
          const c = this.byEntity[e];
          return !!c?.who && !c.who.ia && !c.who.id.startsWith("ia-") && !c.enlace && !this.puerta.has(e) && !this.condiciones.cerrada(c);
        },
        available: (e, key) => this.pantallasVivas.available(e, key),
        revoke: (e, key) => this.pantallasVivas.revoke(e, key),
      },
      confirmarRecepcion: (e,id) => this.pantallasVivas?.confirmarRecepcion(e,id),
      idioma: opts.idioma,
      players: () => this.players(),
      position: (e) => (this.sim.world.alive[e] && tf.has[e] ? { x: fxToFloat(tf.cols.x[e]), y: fxToFloat(tf.cols.y[e]), z: fxToFloat(tf.cols.z[e]) } : null),
      send: (e, bytes) => { const c = this.byEntity[e]; if (!c || this.puerta.has(e)) return; if (c.enlace) { const f = this.features.funcionDe(bytes); if (f !== null && !c.enlace.includes(f)) return; } c.transport.send(bytes, true); }, // a visit hears only its own features
      tick: () => this.sim.tick,
      log: opts.log ?? (() => {}),
      sign: opts.sign,
      storage: opts.storage,
      who: (e) => this.byEntity[e]?.who ?? null,
      puede: (e, accion) => !!this.byEntity[e] && (opts.puede?.(this.byEntity[e]?.who ?? null, accion, e) ?? false),
      activo: opts.activo,
      avatarPropio: opts.avatarPropio,
      medidas: opts.medidas,
      trazoPuntos: opts.trazoPuntos,
      tamano: opts.tamano,
      visible: (e) => this.byEntity[e]?.visible ?? [],
      aventura: opts.aventura,
      recibo: opts.recibos ? (d) => opts.recibos!.firmar(d) : undefined,
      emisor: opts.recibos ? () => opts.recibos!.emisor : undefined,
      verificarRecibo: opts.recibos ? (t) => { const l = opts.recibos!.verificar(t); return l.ok ? { ...l, nuestro: l.nuestro === true } : l; } : undefined,
      teletransportar: (e, cerca, o) => this.teletransportar(e, cerca, o),
      volverASeguro: (e) => this.volverASeguro(e, "pedido"),
      vueltas: () => this.vueltas.splice(0),
      rayo: (e, dir, max) => this.rayo(e, dir, max),
      admitePlataformas: (pasos) => admitePlataformas(this.sim, pasos),
      ordenar: (e, orden, rechazo) => this.ordenar(e, orden, rechazo),
      concederVuelo: (e, concede) => this.concederVuelo(e, concede),
      puedeVolar: (e) => this.puedeVolar(e),
      leyendoNormas: (e) => this.leyendoNormas(e),
      hecho: opts.hecho,
      enSuelo: (e) => !!this.byEntity[e] && !!this.sim.world.alive[e] && onFloor(this.sim, e),
      mando: (e) => this.mandoDe(e),
      impulsos: () => this.impulsosUltimos,
      trepas: () => this.trepasUltimas,
      lanzamientos: () => this.lanzamientosUltimos,
      trepar: (e, on) => { if (!this.byEntity[e] || !this.sim.world.alive[e]) return false; if (on && this.sim.trepar === null) return false; if (on) this.quierenTrepar.add(e); else this.quierenTrepar.delete(e); return true; },
      sentado: (e) => !!this.byEntity[e] && !!this.sim.world.alive[e] && getMotionExtra(this.sim, e).modo === MODO_SENTADO,
      vozBurbujas: (v) => { this.voz.burbujas = v; },
      vozSubtitulos: (e, leen) => { const c = this.byEntity[e]; if (!c) return; if (leen) c.leeSub = true; else { delete c.leeSub; for (const h of this.conns) h.vozLeen?.delete(e); } },
      vozLectores: (e) => this.vozLectores(e),
      vozIA: (f) => { this.voz.dentroDeIA = f; },
    });
    this.pantallasVivas = this.montarPantallas();
    this.entrada = {
      sim: this.sim, opts, conns: this.conns, byEntity: this.byEntity, ocultas: this.ocultas,
      topes: { cola: MAX_QUEUE, tramasPorS: TRAMAS_CONEXION_S, rafaga: TRAMAS_CONEXION_RAFAGA },
      puerta: this.puerta, condiciones: this.condiciones, sitios: this.sitios, suelo: this.suelo,
      features: this.features, voz: this.voz, pantallasVivas: this.pantallasVivas,
      pestanas: { opts, conns: this.conns, recordarSitio: (c, otra) => this.sitios.recordarSitio(c, otra) },
      reloj: () => this.reloj(),
      entra: (c) => this.entra(c),
      identificar: (e, token, pase) => this.identificar(e, token, pase),
      disconnect: (e) => this.disconnect(e),
      entradaDescartada: () => { this.entradasDescartadas++; },
      inundacion: () => { this.cortadosInundacion++; },
    };
    this.sitios.cargarSitios();
  }

  /** M18 trozo 3: the screens people share onto the world's video screens (pantallas.ts holds the rules; here only the world it asks about). */
  readonly pantallasVivas: Pantallas;
  private pantallasLista: { version: number; lista: PantallaMundo[] } = { version: -1, lista: [] };
  private compartirLeido = { version: -1, todos: false };
  /** The world's setting as the server published it; no settings piece (or no bridge to the sheet) = moderators only. */
  private compartirTodos(): boolean {
    const v = this.features.stateVersion;
    if (this.compartirLeido.version !== v) {
      let todos = false;
      for (const [k, x] of this.features.allState()) if (k === `${AJUSTES_ESTADO.feature}:${AJUSTES_ESTADO.clave}`) { todos = compartirDe(x.compartir) === "todos"; break; }
      this.compartirLeido = { version: v, todos };
    }
    return this.compartirLeido.todos;
  }
  private entra(c: Conn): void { this.conns.push(c); this.playersView = null; }
  private montarPantallas(): Pantallas {
    /** Who directs or rules the world (the server's roles). */
    const modera = (e: number) => { const c = this.byEntity[e]; return !!c && (this.features.puede(e, "dirigir") || this.features.puede(e, "mandar")); }; // A07-M11D: the features' limits count too
    const pos = (e: number) => (this.byEntity[e] && this.sim.world.alive[e] ? { x: fxToFloat(this.sim.tf.cols.x[e]), z: fxToFloat(this.sim.tf.cols.z[e]) } : null);
    const aqui = (e: number) => { const c = this.byEntity[e]; return c && !c.enlace && !this.condiciones.cerrada(c) ? c : null; }; // a visit by link and a person behind the gate neither show nor see
    return new Pantallas({
      pantallas: () => {
        const v = this.features.stateVersion;
        if (this.pantallasLista.version !== v) this.pantallasLista = { version: v, lista: pantallasDelEstado(this.features.allState()) };
        return this.pantallasLista.lista;
      },
      posicion: pos,
      primeraClave: (e, key) => this.features.primeraClave(e, key),
      entidades: () => this.conns.map((c) => c.entity),
      puedeEmitir: (e, key) => { const c = aqui(e); return c !== null && ((this.compartirTodos() && !c.who?.ia) || modera(e) || this.features.canShareLive(e, key)); },
      puedeParar: modera,
      puedeVer: (emisor, esp) => {
        if (!aqui(esp)) return false;
        const B = this.voz.burbujas;
        if (B) { // the same privacy as the voice: a closed bubble keeps its screen in and the square out
          const bh = B.de(emisor), bo = B.de(esp);
          if (!(bh >= 0 && bh === bo) && (bh >= 0 || bo >= 0) && ((bh >= 0 && !B.abierta(bh)) || (bo >= 0 && !B.abierta(bo)))) return false;
        }
        return !this.opts.oye || this.opts.oye(emisor, esp); // a personal block hides the screen too
      },
      enviar: (e, bytes) => { this.byEntity[e]?.transport.send(bytes, bytes[1] !== PANTALLA_TRAMA_BAJADA && bytes[1] !== PANTALLA_SONIDO_BAJADA); },
      atascado: (e) => { const c = this.byEntity[e]; return !!c && this.llena(c); }, // BP1: no video is queued behind a socket that does not drain
    });
  }

  // ---- the orders waiting for the next step and the returns made (D-045: the safe spots are sitios.ts) ----
  /** sim 10: the dashes of the last step, in metres (what `api.impulsos()` hands the features). */
  private impulsosUltimos: Impulso[] = [];
  /** sim 11: the climbing of the last step, in metres (`api.trepas()`), and the avatars an agent holds the climb button for (`api.trepar`). */
  private trepasUltimas: Trepa[] = [];
  private readonly quierenTrepar = new Set<number>();
  /** The commands of the last step (`api.mando`): the applied inputs, and for each entity its place in them + 1 (0 = none arrived). */
  private mandos = new Int32Array(0);
  private mandoEn = new Int32Array(0);
  private mandoDe(e: number): Mando | null {
    const k = this.mandoEn[e];
    if (!k) return null;
    const o = (k - 1) * INPUT_STRIDE, b = this.mandos[o + 3];
    return { x: this.mandos[o + 1] / STICK_MAX, z: this.mandos[o + 2] / STICK_MAX, corre: (b & BTN_RUN) !== 0, salta: (b & BTN_JUMP) !== 0 };
  }
  private lanzamientosEnClaves(v: readonly number[]): Lanzamiento[] { const out: Lanzamiento[] = []; for (let i = 0; i + 2 <= v.length; i += 2) out.push({ entity: v[i], pad: this.padClaves[v[i + 1]] ?? "" }); return out; }
  // sim 12: the jump-pad launches of the last step (`api.lanzamientos()`), the pad table's keys (index = the sim's pad index) and the state version they were built from.
  private lanzamientosUltimos: Lanzamiento[] = [];
  private padClaves: string[] = [];
  private padsVersion = -1;
  private ordenes: number[] = []; // [entity, tipo, a, b, c, d] Q16.16, applied by the next step (recorded: part of the replay)
  private readonly pendiente = new Set<number>();
  private readonly vueltas: Vuelta[] = [];
  /** H2 historia 5: avatars a feature has granted flight to, whatever entorno.json's `vuelo` says (forgotten on leave). */
  private readonly concedidosVuelo = new Set<number>();
  private readonly rechazados = new Set<string>(); // order verbs already logged as out of range
  /** D-045: put a connected avatar back on its safe spot at the next step (sitios.ts). */
  volverASeguro(entity: number, motivo: Vuelta["motivo"] = "pedido"): boolean { return this.sitios.volverASeguro(entity, motivo); }
  /** Sesión (reinicio): write now the spot of everybody connected (people only). The host calls it when it is told to stop, before it flushes the storage. */
  guardarSitios(): void { this.sitios.guardarSitios(); }
  /** The spot kept of one person (their last safe place), or undefined. */
  sitioDe(id: string): { x: number; y: number; z: number } | undefined { return this.sitios.sitioDe(id); }
  /** Forget where one person was, in memory and in the file. */
  olvidarSitio(id: string): void { this.sitios.olvidarSitio(id); }

  /** H2 historia 5: may this avatar fly — the world's `vuelo` (none = "nadie") or a feature's grant (`concederVuelo`),
   * whichever says yes. "constructores" reuses STD-052's `build-in-worlds` permission (no new role). */
  puedeVolar(entity: number): boolean {
    if (this.concedidosVuelo.has(entity)) return true;
    const vuelo = this.opts.vuelo ?? "nadie";
    if (vuelo === "todos") return true;
    if (vuelo === "constructores") return this.features.puede(entity, "construir"); // A07-M11D: with the features' limits (an AI acting on a request)
    return false;
  }
  /** H2 historia 5: a feature grants (or takes back) flight for one avatar, regardless of the world's `vuelo`
   * (a potion, a rank…). Forgotten when the avatar leaves. */
  concederVuelo(entity: number, concede = true): void {
    if (concede) this.concedidosVuelo.add(entity); else this.concedidosVuelo.delete(entity);
  }
  /** H2 historia 5: `api.ordenar` — make a connected avatar do something on purpose (QUIETO/EMPUJAR/SENTAR/VOLAR, or
   * PONER/the near spot of `teletransportar`). Queues for the next step (recorded, replayable); the queue itself is
   * capped per tick (ORDENES_TICK_MAX, the rest wait their turn). Returns false when the avatar is gone, a number is
   * out of range (the reason goes to `rechazo`, and to the log once per verb), or (`volar: true`) it has no permission
   * (said once in the log); never throws. */
  ordenar(entity: number, orden: Orden, rechazo?: (motivo: string) => void): boolean {
    const s = this.sim;
    if (!this.byEntity[entity] || !s.world.alive[entity] || !s.tf.has[entity]) return false;
    if (("empujar" in orden || "quieto" in orden || "sentar" in orden) && this.leyendoNormas(entity)) { this.puertaStats.empujes++; return false; } // condiciones/c5: nobody pushes, freezes or seats someone still reading the norms
    const finite = (...ns: number[]) => ns.every((n) => Number.isFinite(n));
    const motivo = fueraDeRango(orden);
    if (motivo !== null) {
      const verbo = motivo.slice(0, motivo.indexOf(":"));
      if (!this.rechazados.has(verbo)) { this.rechazados.add(verbo); this.opts.log?.(`[ordenes] refused, ${motivo}`); }
      rechazo?.(motivo);
      return false;
    }
    if ("poner" in orden) {
      const { x, y, z } = orden.poner;
      this.ordenes.push(entity, ORDER_PONER, fx(x), fx(y), fx(z), 0); this.marcarSalto(entity);
      return true;
    }
    if ("cerca" in orden) {
      return this.teletransportar(entity, orden.cerca, { radios: orden.radios, rumbo: orden.rumbo, caida: orden.caida }) !== null;
    }
    if ("quieto" in orden) {
      if (!finite(orden.quieto) || orden.quieto <= 0) return false;
      const ticks = Math.min(QUIETO_MAX, Math.round(orden.quieto * TICK_HZ));
      this.ordenes.push(entity, ORDER_QUIETO, ticks, 0, 0, 0);
      return true;
    }
    if ("impulso" in orden) {
      const { dx, dz } = orden.impulso;
      if (!finite(dx, dz) || (dx === 0 && dz === 0) || this.leyendoNormas(entity)) return false; // nobody is moved while reading the norms
      this.ordenes.push(entity, ORDER_IMPULSO, Math.max(-STICK_MAX, Math.min(STICK_MAX, Math.round(dx))), Math.max(-STICK_MAX, Math.min(STICK_MAX, Math.round(dz))), 0, 0);
      return true; // queued; the sim itself refuses it in cooldown, in the air, frozen or with no room (the feature reads `impulsos()` to know)
    }
    if ("empujar" in orden) {
      const { vx, vy, vz } = orden.empujar;
      this.ordenes.push(entity, ORDER_EMPUJAR, fx(vx), fx(vy), fx(vz), 0);
      return true;
    }
    if ("sentar" in orden) {
      const { x, y, z, rumbo = 0 } = orden.sentar;
      this.ordenes.push(entity, ORDER_SENTAR, fx(x), fx(y), fx(z), Math.round((rumbo % 360) * 64) | 0);
      return true;
    }
    if ("volar" in orden) {
      if (orden.volar && !this.puedeVolar(entity)) {
        this.opts.log?.(`[ordenes] VOLAR rechazado (sin permiso): entidad ${entity}`);
        return false;
      }
      this.ordenes.push(entity, ORDER_VOLAR, orden.volar ? 1 : 0, 0, 0, 0);
      return true;
    }
    return false;
  }

  /** A client arrives over any transport: spawn its avatar (in the world's spawn area, if it has one), say welcome, listen (conectar.ts). */
  connect(t: Transport, owner = this.conns.length, anfitrion?: string, enlace?: readonly string[], reanuda = false): number {
    return conectar(this.entrada, t, owner, anfitrion, enlace, reanuda);
  }
  /** A03-M8: connections cut for flooding. */
  cortadosInundacion = 0;
  /** How many connections are at the door. They take a place: the host counts them against the world's limit. */
  get enPuerta(): number { return this.puerta.size; }
  /** Who has been at the door longer than `ms` without saying who they are, for the host to close. */
  puertaCaducada(ms: number): number[] { return this.puerta.caducada(this.reloj(), ms); }
  /** I1/P4/H3b: who a connection is, once (identificar.ts). */
  identificar(entity: number, token: string, pase?: string): void { identificar(this.entrada, entity, token, pase); }

  /** condiciones/w4: the text of the conditions changed: offer it again to everyone still behind the gate (condiciones.ts). */
  ofrecerCondiciones(): void { this.condiciones.ofrecerCondiciones(); }
  /** funciones/f1: the world's gate was just switched (the server already changed `condiciones.activa`). */
  puertaCambiada(activa: boolean): void { this.condiciones.puertaCambiada(activa); }
  /** condiciones/c2: is this entity held behind the gate? (uploads ask it too.) Not connected = false. */
  puertaCerrada(entity: number): boolean { return this.condiciones.puertaCerrada(entity); }
  /** condiciones/c5: is this entity inside the bubble, reading the norms? */
  leyendoNormas(entity: number): boolean { return this.condiciones.leyendoNormas(entity); }
  /** Inputs thrown away because a player's queue was full (MAX_QUEUE), all connections since start. A total only: no player is named. */
  entradasDescartadas = 0;
  readonly puertaStats: PuertaStats;

  private reloj(): number { return this.opts.reloj ? this.opts.reloj() : performance.now(); }
  /** Arrival starts the clock even if a page never sends a heartbeat. Autonomous residents and linked games have their own lifecycle. */
  actividadPersonas(): { entity: number; ultima: number }[] {
    const out: { entity: number; ultima: number }[] = [];
    for (const c of this.conns) if (!c.enlace && !c.who?.ia && c.actividad !== undefined) out.push({ entity: c.entity, ultima: c.actividad });
    return out;
  }
  /** H1: the instance's clock in ms, the one `actividadPersonas` is measured with. */
  ahoraMs(): number { return this.reloj(); }
  /** H1: tell ONE person their session closes in `segundos` unless they act (or, with null, that it is cancelled). Nobody else hears it. */
  avisarInactividad(entity: number, segundos: number | null): void {
    const c = this.byEntity[entity];
    if (c) c.transport.send(encodeInactivo(segundos), true);
  }
  private ultimoBarrido = -1;

  /** BP1: snapshots not sent, in total since start, because the connection's socket was over the send-buffer cap. */
  snapshotsSaltados = 0;
  /** BP1: connections cut for never draining (the host closed them with CIERRE_LENTO). */
  cortadosLentos = 0;
  private porCortar: number[] = [];
  /** BP1: is this connection's send buffer over the cap right now? No side effects: voice and shared screens ask it before every frame. */
  private llena(c: Conn): boolean { return (c.transport.buffered?.() ?? 0) > (this.opts.bufferMax ?? SNAPSHOT_BUFFER_MAX); }
  /** BP1: does this connection's socket hold more than the cap? Counts the skipped snapshot, starts (or ends) its stall clock, and
   * after `atascoMs` over the cap queues it to be cut. A transport that cannot say (`buffered` missing: bots, AIs over loopback) never stalls. */
  private atascada(c: Conn): boolean {
    if (!this.llena(c)) { c.atasco = undefined; return false; }
    c.saltados++; this.snapshotsSaltados++;
    const ahora = this.reloj();
    if (c.atasco === undefined) c.atasco = ahora;
    else if (!c.cortada && ahora - c.atasco >= (this.opts.atascoMs ?? SNAPSHOT_STALL_MS)) { c.cortada = true; this.porCortar.push(c.entity); }
    return true;
  }
  /** t_9cb3f636: call a few times a second. Whoever sent heartbeats and then said nothing for `silencio` ms (`oculta`: for a page that
   * said it is in a background tab) is gone: its connection is dropped here (its avatar leaves) and its entity is returned so the
   * server can close the socket. If THIS call comes much later than the 250 ms it is made at (the server itself stalled) nobody is judged: the
   * messages that were waiting have not been read yet, and silence is ours, not theirs. */
  expirarSilencio(silencio = SILENCIO_MS, oculta = SILENCIO_OCULTA_MS): number[] {
    const ahora = this.reloj(), antes = this.ultimoBarrido;
    this.ultimoBarrido = ahora;
    if (antes >= 0 && ahora - antes > 1000) { for (const c of this.conns) if (c.latido) c.latido.visto = ahora; return []; }
    const idos = this.conns.filter((c) => c.latido && ahora - c.latido.visto > (c.latido.oculta ? oculta : silencio)).map((c) => c.entity);
    for (const e of idos) { this.opts.log?.(`[red] ${e}: sin latido, se da por caída`); this.disconnect(e); }
    return idos;
  }

  /** t_9cb3f636: avatars put somewhere on purpose lately (entity → server tick), so their snapshots carry the mark. */
  private saltos = new Map<number, number>();
  private marcarSalto(entity: number): void { this.saltos.set(entity, this.sim.tick); }
  /** The marks still worth sending (the last SALTO_TICKS ticks; snapshots are unreliable, so a mark rides in a few), without the
   * ones of the viewer itself (its own page reconciles). */
  private saltosRecientes(): { id: number; tick: number }[] {
    const t = this.sim.tick, out: { id: number; tick: number }[] = [];
    for (const [id, at] of this.saltos) { if (t - at > SALTO_TICKS) this.saltos.delete(id); else out.push({ id, tick: at }); }
    return out;
  }

  disconnect(entity: number): void {
    if (this.puerta.delete(entity)) { // it never came in: nobody has to be told
      this.byEntity[entity] = undefined; this.ocultas.delete(entity); this.sitios.soltar(entity);
      this.sim.world.despawn(entity);
      return;
    }
    const i = this.conns.findIndex((c) => c.entity === entity);
    if (i < 0) return;
    if (this.conns[i].leyendo) this.condiciones.avisarLeyendo(this.conns[i], false); // condiciones/c5: its bubble goes (the entity number may be someone else's next)
    const enlace = this.conns[i].enlace;
    this.sitios.recordarSitio(this.conns[i]); // Sesión: before its position is gone
    this.sitios.sinEscribir(entity);
    this.conns.splice(i, 1); this.playersView = null; this.ocultas.delete(entity); this.quierenTrepar.delete(entity);
    this.byEntity[entity] = undefined; this.saltos.delete(entity); this.concedidosVuelo.delete(entity); // the entity number may be someone else's next: a grant never passes on
    this.pantallasVivas.salir(entity); // its share ends (and every viewer is told) while it still has a position
    this.features.leave(entity, enlace); // still has a position here; no longer among the players
    // Remove the leaving entity from every observer's visible list. The id may be reused at once; if
    // observers are backpressured their stale snapshot still lists that id, so api.visible would return it and
    // the new occupant's name would arrive before any photo of them. Features read c.visible via api.visible.
    for (const c of this.conns) {
      // Unselected candidates accumulate priority even though they are not in the last snapshot.
      if (c.viewer.priority[entity]) c.viewer.priority[entity] = 0;
      if (c.vozOidas?.considerados.has(entity)) c.vozOidas = undefined;
      if (!c.visible) continue;
      const j = c.visible.indexOf(entity);
      if (j >= 0) c.visible = c.visible.filter((id) => id !== entity);
    }
    // The next connection can reuse this id before the next step. Keep the other orders in place, including deferred ones.
    const orders = this.ordenes;
    let end = 0;
    for (let at = 0; at < orders.length; at += ORDER_STRIDE) {
      if (orders[at] === entity) continue;
      if (at !== end) orders.copyWithin(end, at, at + ORDER_STRIDE);
      end += ORDER_STRIDE;
    }
    orders.length = end;
    // Returns requested from onTick still have a notification waiting for the next tick.
    let kept = 0;
    for (const v of this.vueltas) if (v.entity !== entity) this.vueltas[kept++] = v;
    this.vueltas.length = kept;
    this.sim.world.despawn(entity);
    this.sitios.soltar(entity); this.pendiente.delete(entity);
  }

  /** Convenience for headless runs: a loopback pair whose client end is returned. */
  join(owner: number, anfitrion?: string, enlace?: readonly string[]): Transport & { flush(): void } {
    const [server, client] = loopbackPair();
    this.connect(server, owner, anfitrion, enlace);
    return client;
  }

  /** B2: what each phase of the LAST tick cost, in ms (wall clock), in the order of FASES_TICK. The server copies it into
   * its windows right after tick() (server/metrics.ts); nothing here keeps history and nothing here touches the sim. */
  readonly fasesMs = new Float64Array(FASES_TICK.length);

  private recuperaHasta = 0;
  /** A02-M3B: the loop that drives this instance has just dropped ticks (RECUPERA_TICKS). */
  trasParon(): void { this.recuperaHasta = this.sim.tick + RECUPERA_TICKS; }

  tick(): void {
    const f = this.fasesMs;
    let a = performance.now(), b = a;
    for (const p of [...this.puerta.values()]) p.conn.transport.flush?.();
    for (const c of this.conns) c.transport.flush?.();
    // only avatars whose input arrived advance this tick (gravity too): one input = one step of the owner's clock,
    // so the owner's prediction stays exact when an input comes late (J2)
    const inputs = new Int32Array(this.conns.length * INPUT_STRIDE);
    this.mandos = inputs;
    if (this.mandoEn.length) this.mandoEn.fill(0); else this.mandoEn = new Int32Array(this.opts.capacity);
    let n = 0;
    for (const c of this.conns) {
      if (c.queue.length <= 2) c.atraso = 0;
      else {
        c.atraso = (c.atraso ?? 0) + 1;
        // only an input that does nothing goes, so a runner is never pulled back: the backlog clears at the first pause
        // (but see trasParon). And only while the body neither rises nor falls: in the air every input is a step of gravity
        const trasCorte = this.sim.tick < this.recuperaHasta && this.sim.tick % RECUPERA_CADA === 0;
        if (this.sim.mo.cols.vy[c.entity] === 0 && (trasCorte || (c.atraso > ATRASO_QUIETAS_TICKS && c.queue.some(quieta)))) { descartar(c.queue); c.dropped++; this.entradasDescartadas++; }
      }
      const m = c.queue.shift(); // the ack is the applied seq, so it passes the discarded ones too and the page replays none of them
      if (!m) continue;
      const o = n++ * INPUT_STRIDE;
      inputs[o] = c.entity; inputs[o + 1] = m.mx; inputs[o + 2] = m.mz; inputs[o + 3] = this.quierenTrepar.size && this.quierenTrepar.has(c.entity) ? m.buttons | BTN_TREPAR : m.buttons; c.ack = m.seq;
      this.mandoEn[c.entity] = n;
    }
    b = performance.now(); f[0] = b - a; a = b; // entradas
    this.syncSolids();
    if (this.features.padsVersion !== this.padsVersion) { this.padsVersion = this.features.padsVersion; const p = padsFrom(this.features.allState()); this.padClaves = p?.claves ?? []; setPads(this.sim, p?.pads ?? null); } // sim 12: only when a jump pad was set or removed
    this.suelo.sincronizarTerreno(); // N5: the seeded terrain joins the collision mesh (only when «naturaleza:mundo» changed)
    this.suelo.mallaAlDia();
    b = performance.now(); f[1] = b - a; a = b; // solidos
    // H2 historia 5: at most ORDENES_TICK_MAX orders go into this step; the rest stay queued, in order, for the next one.
    const capInts = ORDENES_TICK_MAX * ORDER_STRIDE;
    const take = this.ordenes.slice(0, capInts); this.ordenes = this.ordenes.slice(capInts);
    const ordenes = take.length ? Int32Array.from(take) : undefined; this.pendiente.clear();
    if (ordenes) this.opts.log?.(`[suelo] tick ${this.sim.tick}: ${ordenes.length / ORDER_STRIDE} orden(es) aplicada(s)${this.ordenes.length ? `, ${this.ordenes.length / ORDER_STRIDE} esperando` : ""}`);
    step(this.sim, inputs.subarray(0, n * INPUT_STRIDE), ordenes); // authority (D-045/H2: orders first, recorded with the inputs)
    this.impulsosUltimos = this.sim.impulsos.length === 0 ? SIN_IMPULSOS : impulsosEnMetros(this.sim.impulsos); // sim 10: who dashed, from where to where
    this.trepasUltimas = this.sim.trepas.length === 0 ? SIN_TREPAS : trepasEnMetros(this.sim.trepas); // sim 11: who climbed, and where
    this.lanzamientosUltimos = this.sim.lanzamientos.length === 0 ? SIN_LANZAMIENTOS : this.lanzamientosEnClaves(this.sim.lanzamientos); // sim 12: who a jump pad threw, and which
    b = performance.now(); f[2] = b - a; a = b; // simulacion
    this.sitios.asegurar(); // D-045: keep the safe spots; under the floor, order the return
    this.sitios.escribirPeriodico(); // Sesión (reinicio): spots to storage
    b = performance.now(); f[3] = b - a; a = b; // seguro
    this.features.tick();
    // The snapshot must include the ride whose box was just sent, even without input.
    if (this.sim.plataformas?.length) this.syncSolids();
    this.pantallasVivas.tick(this.sim.tick); // M18 trozo 3: who is within reach of a shared screen (nothing to do when nobody shares)
    b = performance.now(); f[4] = b - a; a = b; // piezas
    if (this.sim.tick % this.opts.snapshotEvery === 0) { // 20 Hz sim, 10 Hz snapshots by default
      const grid = buildGrid(this.sim), q = cuantizar(this.sim); // E1: every avatar quantized once, not once per viewer
      const saltos = this.saltosRecientes(); // t_9cb3f636: usually empty: the snapshot then has no tail at all
      for (const c of this.conns) {
        if (c.enlace) continue; // a visit walks nowhere and sees nobody: no snapshot (its page never asks for one)
        if (this.atascada(c)) continue; // no send: spend no priority and keep the last snapshot's neighbours
        let visible = selectVisible(this.sim, grid, c.viewer, this.opts.k);
        if (this.ocultas.size || this.puerta.size) visible = visible.filter((id) => !this.ocultas.has(id) && !this.puerta.has(id)); // the visits and who is at the door are nobody's neighbours
        c.transport.send(encodeSnapshot(this.sim, c.entity, c.ack, visible, q, saltos.length ? saltos.filter((j) => j.id !== c.entity && visible.includes(j.id)) : undefined), false);
        c.visible = visible;
      }
      // BP1: asked after the loop: the host's close may remove the connection from `conns`
      for (const e of this.porCortar.splice(0)) { this.cortadosLentos++; this.opts.log?.(`[red] ${e}: su conexión no vacía el buffer de envío, se corta`); this.opts.lento?.(e); }
    }
    f[5] = performance.now() - a; // instantaneas
  }

  /** N16: move a connected avatar on purpose (a feature asked: «ir con», a photo's place) to the first free spot near
   * `cerca` (metres; `radios` rings, heading `rumbo` 0-7, at most `caida` m under `cerca.y`: sim `sitioLibre`), standing
   * still on its floor. Returns where it stands (metres) or null (gone, or no free spot: nothing moved). The owner's page
   * gets its new body in the next snapshot and replays its pending inputs from there (client reconcile). Outside `step`
   * and the reference recording: the fingerprint never sees it. */
  teletransportar(entity: number, cerca: { x: number; y: number; z: number }, o: { radios?: readonly number[]; rumbo?: number; caida?: number } = {}): { x: number; y: number; z: number } | null {
    const s = this.sim;
    if (!this.byEntity[entity] || !s.world.alive[entity] || !s.tf.has[entity]) return null;
    if (fueraDeRango({ cerca, radios: o.radios, caida: o.caida }) !== null) return null;
    const p = sitioLibre(s, fx(cerca.x), fx(cerca.y), fx(cerca.z), o.radios ?? [0], o.rumbo ?? 0, o.caida ?? 1);
    if (!p) return null;
    s.tf.cols.x[entity] = p.x; s.tf.cols.y[entity] = p.y; s.tf.cols.z[entity] = p.z;
    s.mo.cols.vy[entity] = 0; s.mo.cols.air[entity] = 0; s.mo.cols.buf[entity] = 0;
    this.marcarSalto(entity);
    return { x: fxToFloat(p.x), y: fxToFloat(p.y), z: fxToFloat(p.z) };
  }

  /** I1: the guest behind a connected entity (null for bots and before the page showed its token). */
  who(entity: number): Who | null { return this.byEntity[entity]?.who ?? null; }
  /** A05-M4: the guest id made for this connection because it showed no valid token; null when it came with its own. */
  nacida(entity: number): string | null { return this.byEntity[entity]?.nacida ?? null; }

  /** M6 h12: a ray from this player's eyes (EYE_HEIGHT_M over its feet) in direction `dir`, against the world's
   * collision mesh (`sim.mesh`, set by M6's server wiring; none yet = always null — darts and fishing get a clean
   * "nothing there" until a world has a `malla` thing). `dir` need not be unit length; a zero vector is a miss. */
  rayo(entity: number, dir: { x: number; y: number; z: number }, max: number): RayHit | null {
    const s = this.sim;
    if (!this.byEntity[entity] || !s.world.alive[entity] || !s.tf.has[entity] || !s.mesh) return null;
    const len = Math.hypot(dir.x, dir.y, dir.z);
    if (!(len > 0) || !(max > 0)) return null;
    const ox = s.tf.cols.x[entity], oy = s.tf.cols.y[entity] + EYE_HEIGHT, oz = s.tf.cols.z[entity];
    const dx = fx(dir.x / len), dy = fx(dir.y / len), dz = fx(dir.z / len);
    const hit = rayBvh(s.mesh, ox, oy, oz, dx, dy, dz, fx(max));
    if (!hit) return null;
    return { x: fxToFloat(hit.x), y: fxToFloat(hit.y), z: fxToFloat(hit.z), nx: fxToFloat(hit.nx), ny: fxToFloat(hit.ny), nz: fxToFloat(hit.nz), distancia: fxToFloat(hit.t) };
  }

  private solidsVersion = -1;
  private syncSolids(): void {
    if (this.features.solidsVersion === this.solidsVersion) return;
    this.solidsVersion = this.features.solidsVersion;
    actualizarSolidos(this.sim, this.features.allState());
    setTrepar(this.sim, trepablesFrom(this.features.allState()));
    this.solidosRehechos++;
    this.solidosTotales = contarSolidos(this.features.allState());
  }
  /** E6: times the solid boxes were redone (bench / tests). */
  solidosRehechos = 0;
  /** SOL1: solid things in the shared state at the last rebuild, counted whether or not the simulation honours them. */
  solidosTotales = 0;
  /** SOL1: how many of them are beyond SOLIDS_MAX (the simulation does not see them: people walk through). 0 = all count. */
  get solidosPerdidos(): number { return Math.max(0, this.solidosTotales - SOLIDS_MAX); }
  /** E6: the connected entities in join order, one frozen array shared by every reader until someone joins or
   * leaves (then a new one replaces it: whoever is walking the old one keeps a whole, unchanged list). */
  private playersView: readonly number[] | null = null;
  players(): readonly number[] { return this.playersView ??= Object.freeze(this.conns.map((c) => c.entity)); }
  /** dardos enlazados: the entities of the «visitas de enlace» (net/enlace.ts): they are in the sim (a number, a spot for the features) but nobody sees them. */
  private readonly ocultas = new Set<number>();
  /** The connected entities that are a visit of a link and not a person walking the world (tests, /status). */
  visitasDeEnlace(): number[] { return [...this.ocultas]; }
  /** Rebuilds a mesh started (bench / tests: how often the world's mesh is redone). */
  get mallasConstruidas(): number { return this.suelo.mallasConstruidas; }
  /** A02-M8: what the world's creator is told about a raised model floor (terreno.ts). */
  avisoDeSuelo(malla: Bvh | null): string | null { return this.suelo.avisoDeSuelo(malla); }
  /** subtitulos: how many people who read captions were sent this speaker's voice lately (voz.ts). */
  vozLectores(entity: number): number { return this.voz.vozLectores(entity); }
  hash(): number { return stateHash(this.sim); }
  sentBytes(): number { return this.conns.reduce((n, c) => n + c.transport.sentBytes, 0); }
}