// Worker side of a world script (M20). Uses the idea of apps whose script sees ONLY a public
// `app` object (Apps.js in the fork) and transforms it to our constraints: the script runs in an SES Compartment
// inside a worker thread, so the host can kill it on a CPU overrun (worker.terminate) and cap its heap
// (resourceLimits), neither of which an in-thread sandbox can do.
import "ses";
import { Session } from "node:inspector";
import { performance } from "node:perf_hooks";
import { getHeapStatistics } from "node:v8";
import { parentPort, workerData } from "node:worker_threads";
import type { TopesTrabajador } from "./guion.ts";

declare const lockdown: (opciones?: Record<string, unknown>) => void;
declare const Compartment: new (globals?: Record<string, unknown>) => { evaluate(codigo: string): unknown };

lockdown({ errorTaming: "unsafe", consoleTaming: "unsafe", overrideTaming: "severe", stackFiltering: "verbose" });

const puerto = parentPort!;
const manejadores = new Map<string, (datos: unknown) => unknown>();
const texto = (v: unknown) => String(v).slice(0, 500);
const topes = workerData as TopesTrabajador;

// Output caps: counted on this side, so what is dropped never costs the world's thread anything.
const LINEA_MAX = 2000; // characters of one log line, however many parts it has
const ventana = { desde: -Infinity, log: 0, emitir: 0 };
let perdido = { log: 0, emitir: 0, grandes: 0 };
let avisado = -Infinity;
const cabe = (que: "log" | "emitir"): boolean => {
  const t = performance.now();
  if (t - ventana.desde >= 1000) { ventana.desde = t; ventana.log = 0; ventana.emitir = 0; }
  if (ventana[que] >= (que === "log" ? topes.registroS : topes.emitirS)) { perdido[que]++; return false; }
  ventana[que]++; return true;
};

// Buffers live outside the heap, so `resourceLimits` does not see them. Garbage is collected before judging.
const externo = () => getHeapStatistics().external_memory;
const base = externo();
const recoger = () => { const s = new Session(); s.connect(); s.post("HeapProfiler.collectGarbage"); s.disconnect(); };

/** The answer of the call being served. It leaves only when the work the script queued (promises) has run too, so the
 *  call's budget covers all of it: the queue empties before `setImmediate` and before the next message. */
let debida: { id: number; mensaje: unknown } | null = null;
const contestar = (id: number, mensaje: unknown) => { debida = { id, mensaje }; setImmediate(saldar); };
function saldar(): void {
  if (!debida) return;
  const { id, mensaje } = debida; debida = null;
  if (perdido.log + perdido.emitir + perdido.grandes > 0 && performance.now() - avisado >= 1000) {
    avisado = performance.now(); puerto.postMessage({ t: "recorte", ...perdido }); perdido = { log: 0, emitir: 0, grandes: 0 };
  }
  if (externo() - base > topes.buferesBytes) {
    puerto.postMessage({ t: "recogiendo", id }); // collecting is the engine's time, not the call's
    recoger();
    const quedan = externo() - base;
    if (quedan > topes.buferesBytes) { puerto.postMessage({ t: "buferes", mb: Math.round(quedan / 2 ** 20) }); return; } // the host cuts
  }
  puerto.postMessage(mensaje);
}

/** One thing said to the host. Both kinds share the emit cap. */
const mandar = (t: "emitir" | "hacer", nombre: unknown, datos: unknown): void => {
  if (!cabe("emitir")) return;
  const json = JSON.stringify(datos ?? null);
  if (json.length > topes.datosMax) { perdido.grandes++; return; }
  puerto.postMessage({ t, nombre: texto(nombre), datos: JSON.parse(json) });
};

// The whole public surface of a script. Add to this object only; nothing else is visible to it.
const app = Object.freeze({
  on: (nombre: unknown, fn: unknown) => {
    if (typeof nombre === "string" && typeof fn === "function") manejadores.set(nombre, fn as (d: unknown) => unknown);
  },
  off: (nombre: unknown) => { manejadores.delete(texto(nombre)); },
  log: (...partes: unknown[]) => { if (cabe("log")) puerto.postMessage({ t: "log", texto: partes.map(texto).join(" ").slice(0, LINEA_MAX) }); },
  emit: (nombre: unknown, datos?: unknown) => { mandar("emitir", nombre, datos); },
  hacer: (verbo: unknown, datos?: unknown) => { mandar("hacer", verbo, datos); }, // A10-M1: a receiver of the world's cable; the host decides
});

puerto.on("message", (m: { t: string; codigo?: string; id?: number; nombre?: string; datos?: unknown }) => {
  saldar(); // the previous call has nothing left to run: its budget must not pay for this one
  if (m.t === "cargar") {
    try {
      new Compartment({ app }).evaluate(String(m.codigo));
      contestar(0, { t: "listo" });
    } catch (e) { contestar(0, { t: "fallo", id: 0, detalle: texto((e as Error)?.message ?? e) }); }
  } else if (m.t === "evento") {
    const fn = manejadores.get(String(m.nombre));
    const id = m.id!;
    if (!fn) { contestar(id, { t: "fin", id, valor: null, atendido: false }); return; }
    try {
      const valor = fn(m.datos);
      const json = valor === undefined ? "null" : JSON.stringify(valor);
      if (json.length > topes.datosMax) throw new Error(`the answer to «${m.nombre}» has ${json.length} characters, over ${topes.datosMax}`);
      contestar(id, { t: "fin", id, valor: JSON.parse(json), atendido: true });
    } catch (e) { contestar(id, { t: "fallo", id, detalle: texto((e as Error)?.message ?? e) }); }
  }
});
// Up (runtime and lockdown done, listener on): the host sends the script now and starts its load budget.
puerto.postMessage({ t: "arriba" });
