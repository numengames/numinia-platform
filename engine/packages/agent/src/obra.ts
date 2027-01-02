// obra (P5a E4, ADR-080): building with a person's verbs — colocar, mover, borrar, deshacer — as the body's objetos
// intents, checked here first (the model in the library, numbers in range, within ALCANCE_M of the body) and then by the
// server again (objetos: api.puede «construir», caps, undo per builder). Shared by the inhabitant's brain (mente.ts)
// and the MCP bridge of outside agents (mcp-mundo.ts), so both build the same way.
// `colocar` has no scale: place, wait for «hecho» (its id), then `mover` with the scale — what the gizmo does. `mover`
// merges with the current state (stateOf("objetos")), or giro and scale would go back to their defaults.
import { Cuerpo, limpia } from "./index.ts";
import type { Msg } from "../../feature/src/index.ts";

export type Modelo3D = { id: string; nombre: string; modelo: string };
/** `sinConfirmar`: the world did not answer in time, so it is not known whether it happened; `luego` is filled if the answer arrives late. */
export type Resultado = { accion: string; ok: boolean; id?: string; motivo?: string; sinConfirmar?: boolean;
  /** What was sent in this request (what a «hecho» confirms); `primero`: a placement whose size is a second request. */
  valores?: Msg; primero?: Msg; luego?: { ok?: boolean; id?: string; motivo?: string };
  /** This order was NOT sent: an earlier one, given up as unconfirmed, turned out to be done, and this is its object. Said once; a repeat goes. */
  anterior?: string };
export const ALCANCE_M = 40;            // it walks and builds within 40 m of where it stands
export const ALTURA_MAX = 30;           // m above the ground
export const ESCALA_MIN = 0.1, ESCALA_MAX = 10;
export const RESPUESTA_MS = 3000;       // how long it waits for the world to confirm one action
const OBRA_PASO_MS = 300;        // between two build calls: the server drops, with no reply, what goes over an intent's rate (4 a second by default)
export const ACCIONES_OBRA = ["colocar", "mover", "borrar", "deshacer"] as const;
export type AccionObra = (typeof ACCIONES_OBRA)[number];

/** What each house model is, for the model (the library only has ids, names and hashes). */
const COMO_ES: Record<string, string> = {
  bloque: "cubo de 1 × 1 × 1 m apoyado en el suelo (su base queda en y); escalado sirve para mesas, bancos, paredes, escalones, columnas",
  robot: "un robot de juguete, figura decorativa",
  farolillo: "un farolillo de latón de 30 cm que brilla, para una mesa, un poste o el suelo",
};
export { COMO_ES };

type Espera = { verbo: string; envio: number; sobre?: string; op?: number; luego?: NonNullable<Resultado["luego"]>; caducada?: boolean; cerrarSiAbre?: boolean; msg?: Msg; sinEscala?: boolean; sinPregunta?: boolean; resolver?: (r: Omit<Resultado, "accion">) => void };
// Operation numbers of every body of this process come from ONE counter (1…65535, wrapping): any 65535 consecutive operations, whoever sends them, carry
// different numbers, so bodies never share a stretch however many there are (R3-OPS; before, each body started 4096 apart and the 17th overlapped the 1st).
// Only a hint to avoid clashes: the world still binds each number to its kind, person and content. A body made with an explicit first number keeps its own sequence.
let contadorOp = 0;
const numeroDeOperacion = (): number => (contadorOp = contadorOp % 65535 + 1);

/** The reasons of this file that a caller tells apart (any other `motivo` is the world's own words). */
export const MOTIVO = { pendiente: "falta la respuesta anterior del mundo", sinPregunta: "falta la respuesta anterior y este mundo no sabe decir qué fue de esa orden", sinRespuesta: "el mundo no contestó", noVeo: "no veo ese objeto", modelo: "ese modelo no está en la biblioteca", lejos: `ese sitio está a más de ${ALCANCE_M} m`, numeros: "los números no valen" } as const;
const ocupado = (accion: string): Resultado => ({ accion, ok: false, motivo: MOTIVO.pendiente });
/** Only these two do harm when repeated: a second piece, a second undo. */
const NO_REPETIBLES: readonly string[] = ["colocar", "deshacer"];
/** What an order asks for, without the number that tells one send from another. */
const firma = (verbo: string, msg: Msg | undefined): string => JSON.stringify([verbo, { ...msg, op: 0 }]);

/** A number in [min, max] (absent = `def`), or null when it is not one. */
const numero = (v: unknown, min: number, max: number, def?: number): number | null => {
  if (v === undefined || v === null) return def ?? null;
  const x = Number(v);
  return Number.isFinite(x) && x >= min && x <= max ? x : null;
};

export class Obra {
  readonly c: Cuerpo; readonly biblioteca: readonly Modelo3D[];
  private pendiente: Espera | null = null;
  private cierre: Espera | null = null;
  private cierreInterrumpido = false;
  private estado: "libre" | "confirmado" | "incierto" = "libre";
  private activa: { enviada: boolean } | null = null;
  private siguiente?: (seguir: boolean) => void;
  private reserva?: () => void;
  // Operation numbers (objetos `encargo`, field `op`): each opening, renewal or close this body sends carries its own, and the world echoes it with
  // the state that results (`abierto`). A receipt is ours only if its number is one we sent; the latest one says what is true now.
  private op: number | undefined;
  private ultimaOp = 0;
  private huerfanas = new Map<number, number>(); // numbers whose caller gave up (deadline, failed send), with their `envio`: their late receipts are drained, never taken as news
  private envios = 0;                    // sends so far. The world answers in order: a receipt settles what was sent before it, and says nothing of what was sent after
  private ultimaAccion = 0;              // the `envio` of the latest build action
  private conOp = false;                 // the world has echoed one of our numbers at least once (an older world never does: then the receipts are counted as before)
  /** An order whose caller was told «unconfirmed» and that the world later said it did: whoever orders next has to know before a second one goes. */
  private tardia: { verbo: string; firma: string; id: string; sinEscala: boolean; preguntada: boolean; ms: number } | null = null;
  constructor(c: Cuerpo, biblioteca: readonly Modelo3D[] = [], opInicial?: number) {
    this.c = c; this.biblioteca = biblioteca; this.op = opInicial;
    c.s.features.tap((f, e, m) => {
      if (f !== "objetos" || (e !== "hecho" && e !== "rechazado")) return;
      const op = Number(m.op ?? 0) || 0;
      if (op !== 0 && (e === "rechazado" || m.accion === "encargo")) return this.recibirOp(e, m, op);
      // The server can drop an intent without replying. A close proves a previous *different* verb
      // was dropped, but an opening and a close both say «hecho:encargo» and need two receipts.
      if ((this.cierre || this.cierreInterrumpido) && e === "hecho" && m.accion === "encargo" && this.pendiente?.verbo !== "encargo") {
        this.pendiente?.resolver?.({ ok: false, motivo: MOTIVO.sinRespuesta });
        this.pendiente = null;
        // Either close proves release, but a second possible receipt must drain before any new work.
        this.cierre?.resolver?.({ ok: true, id: String(m.id) });
        this.cierre = this.cierreInterrumpido && this.cierre ? { verbo: "encargo", envio: this.cierre.envio } : null;
        this.cierreInterrumpido = false;
        if (!this.cierre) {
          this.estado = "libre";
          this.activa = null; // Later readers of this same receipt can already open the next turn.
        }
        return;
      }
      if (!this.pendiente || (e === "hecho" && m.accion !== this.pendiente.verbo)) return;
      // «hecho» carries no request number, only the verb and the object: another object's is not ours (we stay unconfirmed).
      if (e === "hecho" && this.pendiente.sobre && String(m.id) !== this.pendiente.sobre) return;
      const espera = this.pendiente;
      this.pendiente = null;
      if (e === "hecho" && !espera.resolver && NO_REPETIBLES.includes(espera.verbo)) this.tardia = { verbo: espera.verbo, firma: firma(espera.verbo, espera.msg), id: String(m.id), sinEscala: !!espera.sinEscala, preguntada: false, ms: performance.now() };
      if (espera.luego) Object.assign(espera.luego, e === "hecho" ? { ok: true, id: String(m.id) } : { ok: false, motivo: String(m.motivo ?? "el mundo no lo dejó") });
      espera.resolver?.(e === "hecho" ? { ok: true, id: String(m.id) } : { ok: false, motivo: String(m.motivo ?? "el mundo no lo dejó") });
      // No caller owns an interrupted first opening. Release it once, only if it actually opened.
      if (espera.cerrarSiAbre && !this.cierre && !this.cierreInterrumpido) {
        if (e === "rechazado") this.estado = "libre";
        else void this.cerrarEncargo().catch(() => {});
      }
    });
  }

  private siguienteOp(): number { if (this.op === undefined) return numeroDeOperacion(); this.op = this.op % 65535 + 1; return this.op; }
  private soltarOp(op: number | undefined, envio: number): void {
    if (op === undefined) return;
    this.huerfanas.set(op, envio);
    if (this.huerfanas.size > 16) this.huerfanas.delete(this.huerfanas.keys().next().value!);
  }

  /** A receipt that carries an operation number. Not ours (an older request, another body that held this entity): ignored. */
  private recibirOp(e: string, m: Msg, op: number): void {
    const p = this.pendiente?.op === op ? this.pendiente : null, c = this.cierre?.op === op ? this.cierre : null;
    const envio = c?.envio ?? this.huerfanas.get(op) ?? 0, huerfana = this.huerfanas.delete(op);
    if (!p && !c && !huerfana) return;
    this.conOp = true;
    const abierto = e === "hecho" && m.abierto === true;
    if (p) {
      this.pendiente = null;
      p.resolver?.(abierto ? { ok: true, id: "" } : { ok: false, motivo: e === "rechazado" ? String(m.motivo ?? "el mundo no lo dejó") : "el mundo no abrió el encargo" });
      if (p.cerrarSiAbre && abierto && !this.cierre && !this.cierreInterrumpido) void this.cerrarEncargo().catch(() => {}); // an interrupted first opening that did open
    }
    if (this.pendiente && this.pendiente.verbo !== "encargo" && this.pendiente.envio < envio) { // the world answers in order: an earlier action with no reply was dropped
      this.pendiente.resolver?.({ ok: false, motivo: MOTIVO.sinRespuesta });
      this.pendiente = null;
    }
    if (c) { this.cierre = null; c.resolver?.(abierto ? { ok: false, motivo: "el encargo sigue abierto" } : { ok: true, id: "" }); }
    if (op !== this.ultimaOp) return; // an older receipt says what was true then, not now
    if (huerfana && !abierto && envio < this.ultimaAccion) return; // an order went out after this question: its slot and its turn are its own
    if (abierto) {
      if (!p) { this.estado = "incierto"; void this.cerrarEncargo().catch(() => {}); }
      return;
    }
    // The latest operation says «not open»: the world has nothing of ours open. Any older slot still waiting is moot.
    this.estado = "libre"; this.cierreInterrumpido = false;
    if (this.pendiente && !this.pendiente.resolver) this.pendiente = null;
    if (this.cierre && !this.cierre.resolver) this.cierre = null;
    this.huerfanas.clear();
    if (c || huerfana) this.activa = null; // later readers of this same receipt can already open the next turn
  }

  /** The library's id of a model by its sha256 («subido» when it is not in the library). */
  idDe(sha: unknown): string { return this.biblioteca.find((m) => m.modelo === sha)?.id ?? "subido"; }

  /** One build action. `e`: modelo (a library id), x, y, z, giro, escala_x/_y/_z, nombre; mover/borrar: id. */
  async hacer(accion: AccionObra, e: Record<string, unknown>, signal: AbortSignal | undefined = undefined): Promise<Resultado> {
    if (signal?.aborted) return { accion, ok: false, motivo: "encargo cancelado" };
    if (this.reserva || this.cierre || this.siguiente || this.estado === "incierto") return ocupado(accion);
    if (this.pendiente?.sinPregunta) return { accion, ok: false, motivo: MOTIVO.sinPregunta };
    if (this.pendiente && (!this.pendiente.resolver || this.pendiente.verbo === "encargo")) return ocupado(accion);
    if (this.activa) {
      // One waiting operation, not a queue of intents. Recheck the world and signal when it starts.
      e = { ...e };
      const seguir = await new Promise<boolean>((ok) => {
        const soltar = (vigente: boolean) => {
          clearTimeout(reloj);
          this.siguiente = undefined;
          ok(vigente);
        };
        const reloj = setTimeout(() => soltar(false), RESPUESTA_MS);
        this.siguiente = soltar;
      });
      if (!seguir) return ocupado(accion);
    }
    const operacion = { enviada: false };
    this.activa = operacion;
    try { return await this.ejecutar(accion, e, signal); }
    finally {
      // The reader may already have closed this turn and started another operation.
      if (this.activa === operacion) this.terminar();
    }
  }

  private paso = 0; // when the build calls sent so far are «used up», at one per OBRA_PASO_MS
  /** Callers that chain build calls wait on this before each `hacer`, to stay under the server's rate: the first `seguidas` go at once,
   * then one per OBRA_PASO_MS. Nothing to wait for = no promise, so the send stays in the caller's own turn of the loop. */
  esperarPaso(seguidas = 1): Promise<void> | undefined {
    const ahora = performance.now(); // never the wall clock: set back, it would leave the caller waiting for as long
    this.paso = Math.max(this.paso, ahora) + OBRA_PASO_MS;
    const falta = this.paso - ahora - seguidas * OBRA_PASO_MS;
    if (falta > 0) return new Promise((ok) => setTimeout(ok, falta));
    return undefined;
  }

  /** A reply that never came leaves the slot taken. Outside a request, a caller may ask the world with an empty close: it answers in order, so that reply proves the
   * earlier action was dropped or already answered (never a timer alone: a late receipt cannot pass for the next action's). Nothing is resent.
   * A question that got no reply either is asked again while the action is unanswered. Once it is answered there is nothing left to ask: the question lets go of its slot
   * (its late receipt is drained by its number), or a round trip longer than the wait would trade one unanswered question for another for ever.
   * If the answer shows that the earlier order WAS done, the next `hacer` does not send: it says so (`anterior`). */
  async preguntarPorLaPerdida(): Promise<void> {
    const p = this.pendiente, sabida = this.tardia;
    if ((!p && !this.cierre) || p?.verbo === "encargo" || this.estado !== "libre" || this.activa || this.reserva) return;
    if (this.cierreInterrumpido || (this.cierre && !this.cierre.caducada)) return;
    const soltar = () => { if (this.conOp && !this.pendiente && this.cierre?.caducada) this.cierre = null; return !this.pendiente && !this.cierre; };
    if (soltar()) return;
    this.cierre = null;
    await this.cerrarEncargo().catch(() => {});
    if (p) p.sinPregunta = this.pendiente === p && !this.cierre && !this.cierreInterrumpido; // it could not even be asked: a world with no `encargo` never frees this slot by being asked
    if (this.tardia && this.tardia !== sabida) this.tardia.preguntada = true;
    soltar();
  }

  /** The news of a late order, once: to whatever comes next if a question brought it (its caller decided without knowing), else only to the same order again. */
  private noticia(accion: string, verbo: string, msg: Msg): Resultado | null {
    const t = this.tardia;
    if (!t || !(t.preguntada || t.firma === firma(verbo, msg))) return null;
    this.tardia = null;
    // Old news about a piece that is gone by now says nothing (a while is given: the receipt can come before the piece itself).
    if (!t.preguntada && t.verbo === "colocar" && performance.now() - t.ms > RESPUESTA_MS && !this.existe(t.id)) return null;
    const que = t.verbo === "colocar" ? `y dejó puesto el objeto «${t.id}»${t.sinEscala ? ", sin el tamaño pedido (se le da con «mover»)" : ""}` : `(«${t.verbo}»)`;
    return { accion, ok: false, anterior: t.id, motivo: `la orden anterior sí se hizo ${que}; esta no se ha enviado: mira antes de repetir` };
  }

  private terminar(): void {
    if (this.siguiente && this.activa) {
      this.activa.enviada = false; // keep the slot through the handoff to the next continuation
      this.siguiente(true);
      return;
    }
    this.activa = null;
    this.reserva?.();
  }

  private async ejecutar(accion: AccionObra, e: Record<string, unknown>, signal?: AbortSignal): Promise<Resultado> {
    const n = numero, me = this.c.posicion();
    const cerca = (x: number, z: number) => Math.hypot(x - me.x, z - me.z) <= ALCANCE_M;
    const no = (motivo: string): Resultado => ({ accion, ok: false, motivo });
    const escala = (actual: { sx: number; sy: number; sz: number }) => {
      const sx = n(e.escala_x, ESCALA_MIN, ESCALA_MAX, actual.sx), sy = n(e.escala_y, ESCALA_MIN, ESCALA_MAX, actual.sy), sz = n(e.escala_z, ESCALA_MIN, ESCALA_MAX, actual.sz);
      return sx === null || sy === null || sz === null ? null : { sx, sy, sz };
    };
    if (accion === "deshacer") return this.enviar(accion, "deshacer", {}, signal);
    if (accion === "borrar") return this.existe(e.id) ? this.enviar(accion, "borrar", { id: String(e.id) }, signal) : no(MOTIVO.noVeo);
    if (accion === "colocar") {
      const m = this.biblioteca.find((b) => b.id === e.modelo);
      if (!m) return no(MOTIVO.modelo);
      const x = n(e.x, -2000, 2000), z = n(e.z, -2000, 2000), y = n(e.y, 0, ALTURA_MAX, 0), giro = n(e.giro, -180, 180, 0), s = escala({ sx: 1, sy: 1, sz: 1 });
      if (x === null || z === null || !cerca(x, z)) return no(MOTIVO.lejos);
      if (y === null || giro === null || s === null) return no(MOTIVO.numeros);
      const nombre = limpia(String(e.nombre ?? "")).replace(/[«»]/g, "").trim().slice(0, 40);
      const escalar = s.sx !== 1 || s.sy !== 1 || s.sz !== 1;
      const r = await this.enviar(accion, "colocar", { modelo: m.modelo, x, y, z, ry: giro, nombre, decorado: !nombre }, signal, escalar);
      if (!r.ok || !r.id || !escalar) return r;
      const r2 = await this.enviar(accion, "mover", { id: r.id, x, y, z, rx: 0, ry: giro, rz: 0, ...s }, signal); // colocar has no scale: the same as the gizmo does
      return { ...(r2.ok ? r : r2), id: r.id, valores: r2.valores, primero: r.valores };
    }
    // mover: what it does not say stays as it is
    const v = this.c.s.features.stateOf("objetos").get(String(e.id));
    if (!v) return no(MOTIVO.noVeo);
    const x = n(e.x, -2000, 2000, Number(v.x)), z = n(e.z, -2000, 2000, Number(v.z)), y = n(e.y, 0, ALTURA_MAX, Number(v.y)), giro = n(e.giro, -180, 180, Number(v.ry));
    const s = escala({ sx: Number(v.sx), sy: Number(v.sy), sz: Number(v.sz) });
    if (x === null || z === null || !cerca(x, z)) return no(MOTIVO.lejos);
    if (y === null || giro === null || s === null) return no(MOTIVO.numeros);
    return this.enviar(accion, "mover", { id: String(e.id), x, y, z, rx: Number(v.rx), ry: giro, rz: Number(v.rz), ...s }, signal);
  }

  /** IA4: ask the world to check what this body does next with `por`'s permission (and sign and undo it as them), up to `tope` things for that person today.
   * ok = the person may build, is near, and has cap left; else `motivo` is the world's own words (said to the person as they are). */
  async encargo(por: number, tope: number, signal: AbortSignal | undefined = undefined): Promise<Resultado> {
    if (this.activa || this.reserva) return ocupado("encargo");
    if (signal?.aborted) return { accion: "encargo", ok: false, motivo: "encargo cancelado" };
    // A lost receipt left the last request unknown. The world answers a new close with the state that results: ask it, then go on (never by a timer).
    if (this.conOp && this.estado === "incierto" && (!this.pendiente || this.pendiente.caducada) && this.cierre?.caducada && !this.cierreInterrumpido) {
      const r = await this.cerrarEncargo().catch(() => ocupado("encargo"));
      if (!r.ok) return ocupado("encargo");
      if (this.activa || this.reserva) return ocupado("encargo");
    }
    return this.enviar("encargo", "encargo", { por, tope }, signal);
  }
  /** IA4: end the request (always, when the turn is over): the body goes back to acting only as itself. */
  async cerrarEncargo(): Promise<Resultado> {
    if (this.reserva) return ocupado("encargo");
    // A close has its own receipt. It may follow the last send, never split a placement from its scale.
    if (this.siguiente || this.activa?.enviada === false) {
      await new Promise<void>((ok) => { this.reserva = ok; });
      this.reserva = undefined;
    }
    return this.enviar("encargo", "encargo", { por: -1, tope: 0 }, undefined);
  }

  private existe(id: unknown): boolean { return this.c.s.features.stateOf("objetos").has(String(id)); }

  /** Send one objetos intent as the body and wait for the world's «hecho» or «rechazado». */
  private enviar(accion: string, verbo: string, msg: Msg, signal: AbortSignal | undefined, continua = false): Promise<Resultado> {
    // Check each intent: the turn can end while «colocar» waits for the id needed by «mover».
    if (signal?.aborted) return Promise.resolve({ accion, ok: false, motivo: "encargo cancelado" });
    // A live opening and a close would have indistinguishable receipts. Only overlap after expiry or interruption.
    const cierre = verbo === "encargo" && msg.por === -1;
    const bloqueo = cierre ? this.pendiente?.verbo === "encargo" && !!this.pendiente.resolver : !!this.pendiente || this.estado === "incierto";
    const cierreCaducado = cierre && this.conOp && this.cierre?.caducada === true; // its receipt is drained by its number: a new close may go
    if ((this.cierre && !cierreCaducado) || bloqueo) return Promise.resolve(ocupado(accion));
    const noticia = verbo === "encargo" ? null : this.noticia(accion, verbo, msg);
    if (noticia) return Promise.resolve(noticia);
    const op = verbo === "encargo" ? this.siguienteOp() : undefined;
    if (op !== undefined) { msg = { ...msg, op }; this.ultimaOp = op; }
    else if (verbo === "colocar") msg = { ...msg, op: this.siguienteOp() }; // a resend of the transport is told from a second placement by this number (its receipt carries none)
    const envio = ++this.envios;
    if (verbo !== "encargo") this.ultimaAccion = envio;
    if (cierre && this.estado === "confirmado") this.estado = "incierto"; // A failed send is not a release.
    let s;
    try { s = this.c.hacer("objetos", verbo, msg); }
    catch (error) {
      // A throw can come before or after delivery. Keep a receipt slot, not the failed call.
      if (cierre) {
        // Allow one explicit retry. If that also throws, both replies are still possible.
        this.soltarOp(op, envio);
        if (this.cierreInterrumpido) this.cierre = { verbo, op, envio };
        this.cierreInterrumpido = true;
        this.estado = "incierto";
      } else {
        this.pendiente = { verbo, op, envio, msg, sinEscala: continua, cerrarSiAbre: verbo === "encargo" && this.estado === "libre" };
        this.soltarOp(op, envio);
        this.siguiente?.(false);
        if (verbo === "encargo" || this.estado === "confirmado") this.estado = "incierto";
      }
      throw error;
    }
    if (!s.ok) return Promise.resolve({ accion, ok: false, motivo: s.why });
    return new Promise((ok) => {
      const sobre = verbo === "mover" || verbo === "borrar" ? String(msg.id) : undefined;
      const espera: Espera = { verbo, sobre, op, envio, msg, sinEscala: continua, resolver: (r) => {
        clearTimeout(reloj);
        if (verbo === "encargo" && !cierre && r.ok) this.estado = "confirmado";
        ok({ accion, ...r, valores: msg });
      } };
      const reloj = setTimeout(() => {
        delete espera.resolver; // Keep only the receipt slot, not the turn or its timer.
        espera.caducada = true; // its reply never came in time (unlike a send that threw: that one may not even have left)
        this.soltarOp(op, envio);
        this.siguiente?.(false); // A late receipt must not revive the waiting operation.
        // Only a confirmed request has a caller responsible for closing it, including a failed renewal.
        if (this.estado === "confirmado") this.estado = "incierto";
        else if (verbo === "encargo" && !cierre) {
          this.estado = "incierto";
          void this.cerrarEncargo().catch(() => {});
        }
        espera.luego = {};
        ok({ accion, ok: false, motivo: MOTIVO.sinRespuesta, sinConfirmar: true, luego: espera.luego, valores: msg });
      }, RESPUESTA_MS);
      if (cierre) this.cierre = espera;
      else this.pendiente = espera;
      if (this.activa && verbo !== "encargo" && !continua) {
        this.activa.enviada = true;
        if (!this.siguiente) this.reserva?.();
      }
    });
  }
}
