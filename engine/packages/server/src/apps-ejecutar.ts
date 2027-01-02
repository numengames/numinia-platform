// apps-ejecutar (M20, slice 2): the `main.ts` of each app (M19 folders) runs in the SES sandbox of guion.ts.
//   - one worker per script, so a script past its CPU budget is cut and the cut is REPORTED (log, GET /apps, /metrics.prom);
//   - the script sees only `app` (on/off/log/emit/hacer): no `process`, no files, no network (guion-trabajador.ts);
//   - hot reload: an admin edits `main.ts` (the door in apps-http.ts, or the file on disk) and the script is swapped with no
//     world restart; code that does not even load never replaces the running one (it is tried in a throwaway sandbox first).
// The script is TypeScript (the app format says main.ts): types are stripped with node's own stripTypeScriptTypes, then the
// result is evaluated in the compartment. Syntax that needs a compiler (enum, namespace) is refused with the reason.
// A10-M1: on the world. What app.json declares in `cable` is all a script gets: `oye` (firings of the cable, delivered one at a time) and
// `hace` (reviewed receivers); `app.emit` of a declared event is the signal «<app>.<evento>». The rest is refused and GET /apps says why.
// Pure engine piece (R-1): a world with no apps/ folder, or apps without «main», starts no worker at all.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, watch } from "node:fs";
import type { FSWatcher } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { APP_MAIN_MAX, leerApp } from "./apps.ts";
import type { AppCargada } from "./apps.ts";
import { Guion } from "./guion.ts";
import type { Motivo, Resultado } from "./guion.ts";
import { escribirDuraderoSync } from "../../agent/src/duradero-sync.ts";
import { motivoVerbo, VERBOS_APP } from "../../feature/src/index.ts";
import type { DisparoApp, EnlaceApps, QuienApp } from "../../feature/src/index.ts";

/** Live scripts per world: each is a worker thread (~27 MB of RSS measured, ~70 ms to start). More are listed and not run. */
export const GUIONES_MAX = 8;
export const GUION_CPU_MS = 50;       // one call of a handler
export const GUION_CARGA_MS = 500;    // the script's top level
export const GUION_MEMORIA_MB = 64;   // heap of one script
/** Per app and second: firings delivered to it, and things it asks of the world (`emit` and `hacer` together). */
export const APP_SUCESOS_S = 20;
export const APP_VERBOS_S = 10;
const NEGADAS_S = 5;                  // refusals told per app and second
const INFORMES_MAX = 20;              // last cuts kept per app for GET /apps
const DEBOUNCE_MS = 250;
const RECORTE_LOG_MS = 60_000;        // a script that keeps talking too much gets one log line a minute, not one a second

export type EstadoGuion = "viva" | "cortada" | "error" | "sin-sitio" | "cerrada";
export type Informe = { cuando: string; motivo: Motivo | "carga" | "recorte" | "mundo"; detalle: string };
export type EstadoApp = {
  id: string; estado: EstadoGuion; version: number; sha256: string; bytes: number;
  cortes: { cpu: number; memoria: number; error: number }; recortes: { registro: number; emitir: number; grandes: number }; mundo: { sucesos: number; verbos: number; rechazados: number }; informes: Informe[]; porQue?: string;
};
export type ResultadoRecarga = { ok: true; version: number; sha256: string } | { ok: false; motivo: "app" | "carga" | "ausente" | "sin-main" | "grande" | "tipos"; detalle: string };

/** main.ts → JavaScript the compartment can evaluate. Throws a one-line reason when the types cannot just be erased. */
export function aJavaScript(ts: string): string {
  try { return stripTypeScriptTypes(ts); }
  catch (e) { throw new Error(`main.ts no se puede leer como TypeScript que solo borra tipos (${(e as Error).message.split("\n")[0]}): no uses enum, namespace ni parámetros con modificador`); }
}
const sha = (s: string | Uint8Array): string => createHash("sha256").update(s).digest("hex");

type Viva = { app: AppCargada; guion: Guion | null; estado: EstadoGuion; sha: string; bytes: number; informes: Informe[]; porQue?: string; reloj?: NodeJS.Timeout; vigia?: FSWatcher; ocupada: Promise<unknown>;
  /** The world: totals, this second's count, the queue of firings and how deep in a chain the running one is. */
  mundo: EstadoApp["mundo"]; segundo: { desde: number; sucesos: number; verbos: number; negadas: number }; negada: string; cola: Promise<unknown>; enCola: number; salto: number };

export type OpcionesEjecutor = {
  apps: AppCargada[]; log?: (l: string) => void;
  topeMs?: number; topeCargaMs?: number; memoriaMb?: number; max?: number;
  /** Watch each app folder: an edit of main.ts or app.json on disk reloads it. Default true. */
  vigilar?: boolean;
  /** Called with every cut, so the world can tell its admins. */
  alInforme?: (app: string, motivo: Motivo, detalle: string) => void;
  /** What a script `emit`s and `log`s. */
  alEmitir?: (app: string, nombre: string, datos: unknown) => void;
  /** The world's cable, once there is one (features/disparadores); none = scripts run and reach nothing. */
  cable?: Pick<EnlaceApps, "senal" | "hacer"> | null;
  /** Puts the server's own words (never a script's) in the world's language. */
  decir?: (texto: string) => string;
};

export function crearEjecutorApps(o: OpcionesEjecutor) {
  const log = o.log ?? (() => {}), decir = o.decir ?? ((t: string) => t);
  const vivas = new Map<string, Viva>();
  const opGuion = { topeMs: o.topeMs ?? GUION_CPU_MS, topeCargaMs: o.topeCargaMs ?? GUION_CARGA_MS, memoriaMb: o.memoriaMb ?? GUION_MEMORIA_MB };
  const max = o.max ?? GUIONES_MAX;
  let cerrado = false;

  const informar = (v: Viva, motivo: Informe["motivo"], detalle: string) => {
    v.informes.push({ cuando: new Date().toISOString(), motivo, detalle: (motivo === "error" || motivo === "carga" ? detalle : decir(detalle)).slice(0, 300) }); // error and carga may be the script's own words
    if (v.informes.length > INFORMES_MAX) v.informes.shift();
  };
  /** Room for one more this second? */
  const cabe = (v: Viva, que: "sucesos" | "verbos" | "negadas", tope: number): boolean => {
    const t = performance.now(), s = v.segundo;
    if (t - s.desde >= 1000) { s.desde = t; s.sucesos = s.verbos = s.negadas = 0; }
    return ++s[que] <= tope;
  };
  /** Said once (GET /apps and the log) until the reason changes; every one is counted. */
  const negar = (v: Viva, detalle: string) => {
    v.mundo.rechazados++;
    if (v.negada === detalle || !cabe(v, "negadas", NEGADAS_S)) return;
    v.negada = detalle; informar(v, "mundo", detalle); log(`[app ${v.app.app.id}] ${detalle}`);
  };
  const pedir = (v: Viva, hacerlo: () => string | null) => {
    if (!o.cable) return;
    const mal = cabe(v, "verbos", APP_VERBOS_S) ? hacerlo() : `más de ${APP_VERBOS_S} emit y hacer en un segundo (limits.json app_script_verbs_per_s): lo que sobra se descarta`;
    if (mal === null) v.mundo.verbos++; else negar(v, mal);
  };
  const nuevoGuion = (id: string, v: Viva) => { let dicho = -Infinity; return new Guion({
    ...opGuion,
    alRegistrar: (t) => log(`[app ${id}] ${t}`),
    alEmitir: (n, d) => { o.alEmitir?.(id, n, d); pedir(v, () => v.app.app.eventos.some((e) => e.id === n) ? o.cable!.senal(id, n, v.salto) : `emit «${n.slice(0, 32)}»: no está en «eventos» de app.json; decláralo allí con su «anuncio»`); },
    alHacer: (verbo, d) => pedir(v, () => !(VERBOS_APP as readonly string[]).includes(verbo) ? motivoVerbo(verbo)
      : !(v.app.app.cable?.hace as readonly string[] | undefined)?.includes(verbo) ? `hacer «${verbo}»: app.json no lo declara; añádelo a «cable.hace»` : o.cable!.hacer(verbo, d, v.salto)),
    alInforme: (motivo, detalle) => {
      if (motivo === "cerrado") return;
      v.estado = motivo === "error" ? "error" : "cortada"; v.porQue = motivo === "error" ? detalle : decir(detalle);
      informar(v, motivo, detalle);
      log(`[app ${id}] script ${motivo === "cpu" ? "cortado por pasarse de CPU" : motivo === "memoria" ? "cortado por pasarse de memoria" : "falló"}: ${detalle}`);
      o.alInforme?.(id, motivo, detalle);
    },
    alRecorte: (detalle) => {
      if (v.informes.at(-1)?.motivo === "recorte") v.informes.pop(); // totals: the newest says it all, and the cuts stay listed
      informar(v, "recorte", detalle);
      if (performance.now() - dicho < RECORTE_LOG_MS) return;
      dicho = performance.now(); log(`[app ${id}] salida recortada por pasarse de su tope: ${detalle}`);
    },
  }); };
  const props = (a: AppCargada): Record<string, unknown> => Object.fromEntries(a.app.propiedades.filter((p) => p.porDefecto !== undefined).map((p) => [p.id, p.porDefecto]));
  const alCargar = (a: AppCargada, g: Guion) => g.lanzar("alCargar", { props: props(a) });

  /** Try `codigo` in a throwaway sandbox: it loads (top level inside the CPU budget, no throw) or it does not. */
  const probar = async (id: string, codigo: string): Promise<Resultado> => {
    const g = new Guion({ ...opGuion, alRegistrar: () => {}, alEmitir: () => {} });
    try { return await g.cargar(codigo); } finally { g.cerrar(); }
  };

  const cargar = async (v: Viva, texto: string): Promise<Resultado> => {
    const id = v.app.app.id;
    let js: string;
    try { js = aJavaScript(texto); } catch (e) { return { ok: false, motivo: "error", detalle: (e as Error).message }; }
    if (!v.guion) v.guion = nuevoGuion(id, v);
    v.salto = 0;                                              // a new text starts its own chain
    const r = await v.guion.cargar(js);
    v.sha = sha(texto); v.bytes = Buffer.byteLength(texto);
    if (r.ok && !cerrado) { v.estado = "viva"; v.porQue = undefined; await alCargar(v.app, v.guion); }
    return r;
  };

  /** Work that reaches the queue after parar(): a closed Guion would still start a worker on load, so nothing is tried or written. */
  const yaParado = (id: string): ResultadoRecarga => ({ ok: false, motivo: "ausente", detalle: decir(`no hay una app «${id}» con main.ts corriendo en este mundo`) });

  /** Serialise the work on one app: a reload never overlaps another. */
  const enCola = <T>(v: Viva, f: () => Promise<T>): Promise<T> => {
    const p = v.ocupada.then(f, f); v.ocupada = p.catch(() => {}); return p;
  };

  const vigilarApp = (v: Viva) => {
    if (o.vigilar === false) return;
    try {
      let t: NodeJS.Timeout | undefined;
      v.vigia = watch(v.app.carpeta, { persistent: false }, (_ev, nombre) => {
        if (nombre !== "main.ts" && nombre !== "app.json") return;
        clearTimeout(t);
        t = setTimeout(() => { if (!cerrado) void recargar(v.app.app.id, true); }, DEBOUNCE_MS);
        t.unref?.();
      });
      v.vigia.on("error", () => {});
    } catch { /* a folder that cannot be watched is reloaded by hand through the door */ }
  };

  async function arrancar(): Promise<void> {
    let vivos = 0;
    for (const a of o.apps) {
      const v: Viva = { app: a, guion: null, estado: "cerrada", sha: a.main?.sha256 ?? "", bytes: a.main?.bytes ?? 0, informes: [], ocupada: Promise.resolve(),
        mundo: { sucesos: 0, verbos: 0, rechazados: 0 }, segundo: { desde: -Infinity, sucesos: 0, verbos: 0, negadas: 0 }, negada: "", cola: Promise.resolve(), enCola: 0, salto: 0 };
      if (!a.main) continue;                                  // no «main»: nothing to run, no worker
      vivas.set(a.app.id, v);
      if (vivos >= max) { v.estado = "sin-sitio"; v.porQue = decir(`este mundo corre ${max} scripts a la vez (limits.json app_scripts_max); ${a.app.id} se guarda y se lista, no se ejecuta`); log(`[apps] ${v.porQue}`); continue; }
      vivos++;
      const texto = readFileSync(join(a.carpeta, "main.ts"), "utf8");
      const r = await cargar(v, texto);
      if (cerrado) { v.estado = "cerrada"; break; }            // parar() arrived while it loaded: no watcher, no further app
      if (r.ok) log(`[apps] «${a.app.id}» corre en la caja SES (CPU ${opGuion.topeMs} ms por llamada, memoria ${opGuion.memoriaMb} MB)`);
      else { v.estado = r.motivo === "cpu" || r.motivo === "memoria" ? "cortada" : "error"; v.porQue = r.detalle; informar(v, "carga", r.detalle); log(`[apps] «${a.app.id}» no arranca: ${r.detalle}`); }
      vigilarApp(v);
    }
  }

  /** Re-read the app from disk and swap the running script for it. A main.ts that does not load leaves the old one running. */
  function recargar(id: string, deDisco = false): Promise<ResultadoRecarga> {
    const v = vivas.get(id);
    if (!v) return Promise.resolve({ ok: false, motivo: "ausente", detalle: decir(`no hay una app «${id}» con main.ts corriendo en este mundo`) });
    return enCola(v, async (): Promise<ResultadoRecarga> => {
      if (cerrado) return yaParado(id);
      const lec = leerApp(v.app.carpeta, id);
      if (!lec.ok) { const d = lec.issues.map((i) => `${i.path}: ${decir(i.message)}`).join("; "); informar(v, "carga", d); log(`[apps] «${id}» cambió y no vale, sigue el script de antes: ${d}`); return { ok: false, motivo: "app", detalle: d }; }
      if (!lec.cargada.main) return { ok: false, motivo: "sin-main", detalle: decir("app.json ya no dice «main»: quítale el script con el editor de ficheros o vuelve a ponerlo") };
      const texto = readFileSync(join(lec.cargada.carpeta, "main.ts"), "utf8");
      if (deDisco && sha(texto) === v.sha && isDeepStrictEqual(lec.cargada.app, v.app.app)) return { ok: true, version: v.guion?.version ?? 0, sha256: v.sha }; // our own write, already applied
      let js: string;
      try { js = aJavaScript(texto); } catch (e) { const d = (e as Error).message; informar(v, "carga", d); log(`[apps] «${id}» cambió y no vale, sigue el script de antes: ${d}`); return { ok: false, motivo: "tipos", detalle: d }; }
      const prueba = await probar(id, js);
      if (cerrado) return yaParado(id);
      if (!prueba.ok) { informar(v, "carga", prueba.detalle); log(`[apps] «${id}» cambió y no carga (${prueba.motivo}), sigue el script de antes: ${prueba.detalle}`); return { ok: false, motivo: "carga", detalle: prueba.detalle }; }
      // The object is the one the world listed at start (GET /apps reads it): update it in place. `activos` stays: /a/ only serves what was read at start.
      Object.assign(v.app, { app: lec.cargada.app, main: lec.cargada.main, avisos: lec.cargada.avisos });
      const r = await cargar(v, texto);
      if (!r.ok) return { ok: false, motivo: "carga", detalle: r.detalle };
      log(`[apps] «${id}» recargado en caliente (versión ${v.guion!.version}, ${v.sha.slice(0, 8)})`);
      return { ok: true, version: v.guion!.version, sha256: v.sha };
    });
  }

  /** Admin edit: check the new text, write main.ts atomically, swap the running script. Nothing is written if it does not load. */
  function escribir(id: string, texto: string): Promise<ResultadoRecarga> {
    const v = vivas.get(id);
    if (!v) return Promise.resolve({ ok: false, motivo: "ausente", detalle: decir(`no hay una app «${id}» con main.ts corriendo en este mundo`) });
    if (Buffer.byteLength(texto) > APP_MAIN_MAX) return Promise.resolve({ ok: false, motivo: "grande", detalle: decir(`${Buffer.byteLength(texto)} bytes: el tope de un main.ts es ${APP_MAIN_MAX} (limits.json app_main_max_kb)`) });
    return enCola(v, async (): Promise<ResultadoRecarga> => {
      if (cerrado) return yaParado(id);
      let js: string;
      try { js = aJavaScript(texto); } catch (e) { return { ok: false, motivo: "tipos", detalle: (e as Error).message }; }
      const prueba = await probar(id, js);
      if (cerrado) return yaParado(id);
      if (!prueba.ok) { informar(v, "carga", prueba.detalle); log(`[apps] edición de «${id}» rechazada (${prueba.motivo}): ${prueba.detalle}`); return { ok: false, motivo: "carga", detalle: prueba.detalle }; }
      const ruta = join(v.app.carpeta, "main.ts"), tmp = `${ruta}.nuevo`;
      escribirDuraderoSync(tmp, ruta, texto);
      const r = await cargar(v, texto);
      if (!r.ok) return { ok: false, motivo: "carga", detalle: r.detalle };
      log(`[apps] «${id}» editado y recargado en caliente (versión ${v.guion!.version}, ${v.sha.slice(0, 8)})`);
      return { ok: true, version: v.guion!.version, sha256: v.sha };
    });
  }

  const leerTexto = (id: string): string | null => {
    const v = vivas.get(id); const ruta = v && join(v.app.carpeta, "main.ts");
    return ruta && existsSync(ruta) ? readFileSync(ruta, "utf8") : null;
  };

  const estado = (): EstadoApp[] => [...vivas.values()].map((v) => ({
    id: v.app.app.id, estado: v.estado, version: v.guion?.version ?? 0, sha256: v.sha, bytes: v.bytes,
    cortes: { ...(v.guion?.cortes ?? { cpu: 0, memoria: 0, error: 0 }) }, recortes: { ...(v.guion?.recortes ?? { registro: 0, emitir: 0, grandes: 0 }) }, mundo: { ...v.mundo }, informes: [...v.informes], ...(v.porQue ? { porQue: v.porQue } : {}),
  }));
  /** Does its app.json ask for receivers of the cable? (who may write its script: apps-http.ts) */
  const actua = (id: string): boolean => (vivas.get(id)?.app.app.cable?.hace.length ?? 0) > 0;
  const estadoDe = (id: string) => estado().find((e) => e.id === id) ?? null;
  /** Rows for numinia_guion_cortes_total{app,motivo}. */
  const cortes = (): [string, string, number][] => estado().flatMap((e) => (["cpu", "memoria", "error"] as const).map((m): [string, string, number] => [e.id, m, e.cortes[m]]));

  /** Run a handler of an app's script. Never throws. */
  async function lanzar(id: string, nombre: string, datos: unknown = null): Promise<Resultado> {
    const v = vivas.get(id);
    if (!v?.guion || v.estado === "sin-sitio") return { ok: false, motivo: "cerrado", detalle: decir(`la app «${id}» no tiene un script corriendo`) };
    const r = await v.guion.lanzar(nombre, datos);
    if (r.ok && v.estado !== "viva") { v.estado = "viva"; v.porQue = undefined; } // the next call after a cut started a fresh worker
    return r;
  }

  /** The cable fired: hand it to the apps that hear that trigger. One firing at a time per app, so each has its own CPU budget and what the
   * script asks for meanwhile belongs to this one (`salto`: how long the chain is). */
  function alDisparar(d: DisparoApp, quien: () => QuienApp, salto: number): void {
    let q: QuienApp | null = null;
    for (const v of vivas.values()) {
      if (v.estado === "sin-sitio" || v.estado === "cerrada") continue;
      for (const oye of v.app.app.cable?.oye ?? []) {
        if (oye.suceso !== d.suceso || oye.disparador !== d.disparador) continue;
        if (!cabe(v, "sucesos", APP_SUCESOS_S) || v.enCola >= APP_SUCESOS_S) { negar(v, `más de ${APP_SUCESOS_S} sucesos en un segundo o esperando (limits.json app_script_events_per_s): lo que sobra se descarta`); continue; }
        const datos = { ...d, ...(q ??= quien()) };
        v.enCola++;
        v.cola = v.cola.then(async () => {
          if (cerrado) return;
          v.salto = salto;                                    // and it stays: what an async handler asks for after answering is still this chain
          const r = await lanzar(v.app.app.id, oye.evento, datos);
          if (r.ok && r.atendido) v.mundo.sucesos++;
          else if (r.ok) negar(v, `llega «${oye.evento}» y main.ts no lo oye: escribe app.on("${oye.evento}", …) o quítalo de «cable.oye»`);
        }).finally(() => { v.enCola--; });
      }
    }
  }

  function parar(): void {
    cerrado = true;
    for (const v of vivas.values()) { v.vigia?.close(); v.guion?.cerrar(); v.estado = "cerrada"; }
  }

  return { alDisparar, arrancar, recargar, escribir, leerTexto, estado, estadoDe, cortes, lanzar, parar, actua, tiene: (id: string) => vivas.has(id), vivos: () => [...vivas.values()].filter((v) => v.estado !== "sin-sitio").length };
}
export type EjecutorApps = ReturnType<typeof crearEjecutorApps>;
