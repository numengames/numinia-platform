// World scripts (M20): the `main.ts` of an app runs here, in an SES compartment inside a worker thread.
//  - sees only the public `app` object (on/off/log/emit): no `process`, no files, no network, no `require`;
//  - every call has a CPU budget (`topeMs`, CPU time of its thread); past it the worker is killed and the overrun is
//    reported. A second, independent timer cuts at `GUION_MURO_VECES` times the budget of wall time: a thread inside one long
//    native call answers nothing, not even how much CPU it has used;
//  - the load budget (`topeCargaMs`) starts when the worker says it is up: starting the thread is not the script's time;
//    An answer leaves the worker only when the work the script queued has run too, so the budget covers that work;
//  - the heap is capped (`memoriaMb`) and so are the buffers outside it (`buferesMb`: judged after a collection when a call
//    ends, and at `GUION_BUFERES_PICO` times that while it runs); going over kills only the script, never the world;
//  - log lines and emits have a cap per second, and what a script hands over has a size cap: the rest is dropped, counted, told;
//  - after `GUION_CORTES_LIBRES` cuts in a row each restart waits twice as long as the one before, up to `GUION_PAUSA_MAX_MS`;
//  - `recargar` swaps the code with no world restart (hot reload; the caller decides who may ask for it).
// Copies: a public API object for world apps, and SES/Endo (Compartment); changes: a worker thread per script
// so a runaway loop can be cut, which an in-thread eval cannot do.
import { Worker } from "node:worker_threads";

/** `espera`: not started, the script is paused after several cuts in a row. */
export type Motivo = "cpu" | "memoria" | "error" | "cerrado" | "espera";
export type Resultado = { ok: true; valor: unknown; atendido: boolean } | { ok: false; motivo: Motivo; detalle: string };
export interface OpcionesGuion {
  topeMs?: number; topeCargaMs?: number; memoriaMb?: number; buferesMb?: number;
  /** Milliseconds of a clock that only goes forward (tests move it by hand). */
  reloj?: () => number;
  /** How long the thread may take to start, and the module it runs (tests swap it for a slow or dead one). */
  arranqueMs?: number; trabajador?: URL;
  alRegistrar?: (texto: string) => void;
  alEmitir?: (nombre: string, datos: unknown) => void;
  /** `app.hacer(verbo, datos)`: the script asks for something in the world. Nothing is checked here. */
  alHacer?: (verbo: string, datos: unknown) => void;
  /** Called on every cut or crash, so the world can tell its admins. */
  alInforme?: (motivo: Motivo, detalle: string) => void;
  /** Called when output was dropped (at most once per second), with the totals so far. The script keeps running. */
  alRecorte?: (detalle: string) => void;
}
/** What the worker enforces on its own side. */
export type TopesTrabajador = { registroS: number; emitirS: number; datosMax: number; buferesBytes: number };

type Pendiente = { resolver: (r: Resultado) => void; reloj?: NodeJS.Timeout; muro?: NodeJS.Timeout; plazo?: object };

/** The thread, the runtime and the lockdown (limits.json app_script_boot_ms). Not the script's budget. */
export const GUION_ARRANQUE_MS = 10_000;
/** Wall-clock backstop of both budgets, in times the budget (limits.json app_script_wall_factor). */
export const GUION_MURO_VECES = 5;
/** Buffers a script may hold outside its heap (limits.json app_script_buffers_mb); while a call runs, garbage included, this many times that. */
export const GUION_BUFERES_MB = 64;
const GUION_BUFERES_PICO = 2;
/** Output of one script per second, and characters of JSON in one emit or answer (limits.json app_script_log_per_s, _emit_per_s, _data_max_kb). */
export const GUION_REGISTRO_S = 50;
export const GUION_EMITIR_S = 50;
export const GUION_DATOS_MAX = 16 * 1024;
/** Cuts in a row: the first ones restart at once, then 1 s, 2 s, 4 s… up to the cap (limits.json app_script_pause_max_s).
 *  The row ends after a calm stretch, not after one good call: a script that alternates would never wait. */
const GUION_CORTES_LIBRES = 2;
export const GUION_PAUSA_MAX_MS = 60_000;
const GUION_CALMA_MS = 60_000;
/** How often a running call is looked at. A shorter call is judged only when it ends. */
const MIRAR_MS = 50;

/** CPU spent by the thread so far, ms. Node < 24.6 cannot ask: the wall clock stands in, as if the thread never stalled. */
const cpuDe = (w: Worker): Promise<number> => typeof w.cpuUsage === "function"
  ? w.cpuUsage().then((u) => (u.user + u.system) / 1000) : Promise.resolve(performance.now());

export class Guion {
  readonly topeMs: number; readonly topeCargaMs: number; readonly memoriaMb: number; readonly arranqueMs: number; readonly buferesMb: number;
  /** +1 on every load or reload, so callers can tell which code answered. */
  version = 0;
  /** Times the script was cut for using too much CPU (OpenMetrics: numinia_guion_cortes_total{motivo="cpu"}). */
  cortes: Record<"cpu" | "memoria" | "error", number> = { cpu: 0, memoria: 0, error: 0 };
  /** Output dropped since the world started. */
  recortes = { registro: 0, emitir: 0, grandes: 0 };
  private codigo = "";
  private trabajador: Worker | null = null;
  private listo: Promise<Resultado> | null = null;
  private pendientes = new Map<number, Pendiente>();
  private siguienteId = 1;
  private cerrado = false;
  private seguidos = 0;         // cuts in a row
  private hasta = -Infinity;    // when the last cut's pause ends
  private readonly reloj: () => number;

  private readonly op: OpcionesGuion;
  constructor(op: OpcionesGuion = {}) {
    this.op = op;
    this.topeMs = op.topeMs ?? 50; this.topeCargaMs = op.topeCargaMs ?? 500; this.memoriaMb = op.memoriaMb ?? 64;
    this.arranqueMs = op.arranqueMs ?? GUION_ARRANQUE_MS; this.buferesMb = op.buferesMb ?? GUION_BUFERES_MB;
    this.reloj = op.reloj ?? (() => performance.now());
  }

  /** Load (or replace) the script. Resolves once its top level has run. New code starts with no pause. */
  async cargar(codigo: string): Promise<Resultado> {
    this.codigo = codigo; this.version++; this.seguidos = 0; this.hasta = -Infinity;
    this.matar("cerrado", "recargado");
    return this.arrancar();
  }
  recargar(codigo: string): Promise<Resultado> { return this.cargar(codigo); }

  /** Run the script's handler for `nombre`. Never throws: a bad script answers `{ ok: false }`. */
  async lanzar(nombre: string, datos: unknown = null): Promise<Resultado> {
    if (this.cerrado) return { ok: false, motivo: "cerrado", detalle: "closed" };
    if (!this.trabajador) {
      const falta = this.hasta - this.reloj();
      if (falta > 0) return { ok: false, motivo: "espera", detalle: `paused after ${this.seguidos} cuts in a row, ${Math.ceil(falta / 1000)} s left` };
      const r = await this.arrancar(); if (!r.ok) return r;
    }
    else if (this.listo) { const r = await this.listo; if (!r.ok) return r; }
    const w = this.trabajador;
    if (!w) return { ok: false, motivo: "error", detalle: "no worker" };
    const id = this.siguienteId++;
    return new Promise<Resultado>((resolver) => {
      const p: Pendiente = { resolver };
      this.pendientes.set(id, p);
      this.presupuestar(w, id, p, this.topeMs, `over ${this.topeMs} ms in «${nombre}»`);
      try { w.postMessage({ t: "evento", id, nombre, datos }); }
      catch (e) { this.terminarPendiente(id, { ok: false, motivo: "error", detalle: "payload not cloneable: " + (e as Error).message }); }
    });
  }

  cerrar(): void { this.cerrado = true; this.matar("cerrado", "closed"); }

  private arrancar(): Promise<Resultado> {
    const workerData: TopesTrabajador = { registroS: GUION_REGISTRO_S, emitirS: GUION_EMITIR_S, datosMax: GUION_DATOS_MAX, buferesBytes: this.buferesMb * 2 ** 20 };
    const w = new Worker(this.op.trabajador ?? new URL("./guion-trabajador.ts", import.meta.url), {
      resourceLimits: { maxOldGenerationSizeMb: this.memoriaMb, maxYoungGenerationSizeMb: 8 }, env: {}, stdout: false, stderr: false, workerData,
    });
    this.trabajador = w;
    w.on("message", (m: { t: string; id?: number; valor?: unknown; atendido?: boolean; detalle?: string; texto?: string; nombre?: string; datos?: unknown; mb?: number; log?: number; emitir?: number; grandes?: number }) => {
      if (w !== this.trabajador) return;
      if (m.t === "log") this.op.alRegistrar?.(m.texto ?? "");
      else if (m.t === "emitir") this.op.alEmitir?.(m.nombre ?? "", m.datos);
      else if (m.t === "hacer") this.op.alHacer?.(m.nombre ?? "", m.datos);
      else if (m.t === "recorte") {
        const r = this.recortes; r.registro += m.log ?? 0; r.emitir += m.emitir ?? 0; r.grandes += m.grandes ?? 0;
        this.op.alRecorte?.(`dropped so far: ${r.registro} log lines (over ${GUION_REGISTRO_S} per second), ${r.emitir} emits (over ${GUION_EMITIR_S} per second), ${r.grandes} emits over ${GUION_DATOS_MAX} characters`);
      }
      else if (m.t === "recogiendo") { const p = this.pendientes.get(m.id!); if (p) this.presupuestar(w, m.id!, p, this.topeCargaMs, `over ${this.topeCargaMs} ms collecting its garbage`); }
      else if (m.t === "buferes") this.cortar("memoria", `${m.mb} MB held in buffers, over ${this.buferesMb} MB`);
      else if (m.t === "fin") this.terminarPendiente(m.id!, { ok: true, valor: m.valor, atendido: !!m.atendido });
      else if (m.t === "fallo" && m.id) { this.cortes.error++; this.op.alInforme?.("error", m.detalle ?? ""); this.terminarPendiente(m.id, { ok: false, motivo: "error", detalle: m.detalle ?? "" }); }
    });
    w.on("error", (e: Error & { code?: string }) => {
      if (w !== this.trabajador) return;
      this.cortar(e.code === "ERR_WORKER_OUT_OF_MEMORY" ? "memoria" : "error", e.message);
    });
    this.listo = new Promise<Resultado>((resolver) => {
      const arranque = setTimeout(() => this.cortar("error", `the worker did not start in ${this.arranqueMs} ms`), this.arranqueMs);
      const id = 0;
      this.pendientes.set(id, { resolver: (r) => { this.listo = null; resolver(r); }, reloj: arranque });
      w.on("message", (m: { t: string; detalle?: string }) => {
        if (w !== this.trabajador) return;
        if (m.t === "arriba") {
          const p = this.pendientes.get(id); if (!p) return;
          clearTimeout(p.reloj);
          this.presupuestar(w, id, p, this.topeCargaMs, `top level over ${this.topeCargaMs} ms`);
          w.postMessage({ t: "cargar", codigo: this.codigo });
        }
        else if (m.t === "listo") this.terminarPendiente(id, { ok: true, valor: null, atendido: true });
        else if (m.t === "fallo" && !this.listo) return;
        else if (m.t === "fallo") this.cortar("error", m.detalle ?? "");
      });
    });
    return this.listo;
  }

  /** Cut the worker once `p` has used `tope` ms of CPU, or after `GUION_MURO_VECES` times that of wall time.
   *  Call it BEFORE sending the work: the first sample is the zero. */
  private presupuestar(w: Worker, id: number, p: Pendiente, tope: number, detalle: string): void {
    clearTimeout(p.reloj); clearTimeout(p.muro);
    const plazo = p.plazo = {}; // a newer budget for the same call retires this one
    const cero = cpuDe(w);
    cero.catch(() => {});
    const vigente = () => w === this.trabajador && this.pendientes.get(id) === p && p.plazo === plazo;
    const cortar = () => { if (vigente()) this.cortar("cpu", detalle); };
    // Never behind an await on the worker: a thread stuck in native code leaves `cpuUsage` unanswered.
    // setImmediate: if the HOST stalled, an answer already waiting is read before judging.
    p.muro = setTimeout(() => setImmediate(cortar), tope * GUION_MURO_VECES);
    const mirar = async () => {
      let gastado = 0, fuera = 0;
      try { gastado = (await cpuDe(w)) - (await cero); fuera = (await w.getHeapStatistics()).external_memory / 2 ** 20; } catch { return; } // the thread is ending: its own event says why (out of memory), and the wall clock is still running
      if (!vigente()) return; // it answered meanwhile
      if (gastado >= tope) cortar();
      else if (fuera > this.buferesMb * GUION_BUFERES_PICO) this.cortar("memoria", `${Math.round(fuera)} MB in buffers while running, over ${this.buferesMb * GUION_BUFERES_PICO} MB`);
      else p.reloj = setTimeout(mirar, Math.max(1, Math.min(MIRAR_MS, tope - gastado)));
    };
    p.reloj = setTimeout(mirar, Math.min(MIRAR_MS, tope));
  }

  private terminarPendiente(id: number, r: Resultado): void {
    const p = this.pendientes.get(id); if (!p) return;
    clearTimeout(p.reloj); clearTimeout(p.muro); this.pendientes.delete(id); p.resolver(r);
  }
  /** Kill the worker, report why, and answer everything waiting. The next `lanzar` starts a fresh one. */
  private cortar(motivo: "cpu" | "memoria" | "error", detalle: string): void {
    const t = this.reloj();
    if (t - this.hasta > GUION_CALMA_MS) this.seguidos = 0;
    this.seguidos++;
    const pausa = this.seguidos <= GUION_CORTES_LIBRES ? 0 : Math.min(GUION_PAUSA_MAX_MS, 1000 * 2 ** (this.seguidos - GUION_CORTES_LIBRES - 1));
    this.hasta = t + pausa;
    const dicho = pausa ? `${detalle}; ${this.seguidos} cuts in a row: it waits ${pausa / 1000} s before starting again` : detalle;
    this.cortes[motivo]++; this.op.alInforme?.(motivo, dicho);
    this.matar(motivo, dicho);
  }
  private matar(motivo: Motivo, detalle: string): void {
    const w = this.trabajador; this.trabajador = null; this.listo = null;
    for (const id of [...this.pendientes.keys()]) this.terminarPendiente(id, { ok: false, motivo, detalle });
    if (w) void w.terminate();
  }
}
