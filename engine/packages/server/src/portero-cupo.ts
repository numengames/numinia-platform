// portero-cupo (H4): how many world processes may live at once, and which empty one makes room for a newcomer.
// Pure logic: it never forks, never listens, never reads files. The parent (portero.ts) hands it a function that
// starts a process (portero-proceso.ts) and gets back two verbs: `actual` (is the world awake, on which internal
// port?) and `despertar` (wake it, or say there is no room).
//
// Rules, in order of importance:
//   1. One instance per world, even with concurrent requests: they all share the same start-up promise.
//   2. At most `max` processes count, and a process counts from the moment it is asked for until it has really
//      exited: starting and closing ones hold a slot too. `max` is configuration, nothing here fixes a number.
//   3. Every decision that depends on how full we are runs one at a time (a queue), so two newcomers can never both
//      be given the same freed slot. Waiting for a start-up or for a world's own answer is outside the queue.
//   4. Room is made by asking the EMPTY world whose last real exit is oldest to sleep. "Last real exit" is the
//      moment its visitor count went to 0 (or, if nobody ever came, the moment it listened). Reads (`actual`,
//      `despertar` on a live world) never touch that age. A world that nobody has entered yet is protected while
//      its page loads (`graciaMs`, 15 s by default, measured with the injected monotonic clock).
//   5. The decision is re-checked by the process itself: `dormir()` answers false when someone is there (the parent's
//      count may be a few milliseconds old). Then the next oldest is tried, once each, never in a loop.
//   6. All taken -> null, and 'lleno' is registered.
//
// Contract with whoever supplies the process (see `Proceso`): `dormir()` resolves true only after the process has
// exited (so `salida` has resolved or is about to) and false when it is busy; `salida` resolves on any exit, natural
// or not. A child that never exits keeps its slot: closing hung children is the parent's job (time limits).

/** What the parent gives us for each world: all that is needed, structurally typed. */
export type Proceso = { listo: Promise<number>; dormir: () => Promise<boolean>; salida: Promise<void> };
export type Evento = "despertar" | "dormir" | "lleno" | "reciclar" | "fallo";
export type Opciones = {
  /** Monotonic clock in milliseconds. Default: performance.now() (never Date.now(): wall clocks jump). */
  ahora?: () => number;
  /** Initial grace for a world nobody has entered yet, in ms. Default 15000. */
  graciaMs?: number;
};
export type Cupo = {
  /** Internal port of the live world, undefined when it is asleep, starting, or being asked to sleep. */
  actual: (id: string) => number | undefined;
  /** Port of the awake world; null when full; rejects when it could not start. */
  despertar: (id: string) => Promise<number | null>;
};

const GRACIA_POR_DEFECTO_MS = 15_000;

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void };
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

// arrancando: asked for, not listening yet. vivo: listening. probando: we asked it to sleep, no answer yet.
// cerrando: it is going or failed; it keeps its slot until it has really exited.
type Estado = "arrancando" | "vivo" | "probando" | "cerrando";
type Entrada = {
  id: string;
  seq: number; // arrival order, breaks ties between equally old empties
  estado: Estado;
  proceso: Proceso | null;
  puerto: number;
  visitantes: number;
  tuvoVisitantes: boolean; // grace is only for the first entry
  listoEn: number;
  vacioDesde: number; // monotonic time of the last real exit (or of listening, if nobody ever came)
  arrancado: boolean; // it listened at some point: 'dormir' is registered on its exit
  fallado: boolean; // 'fallo' already registered
  salio: boolean; // the process has exited
  ready: Deferred<number>;
  fin: Deferred<void>; // resolves once the exit has been processed
  espera: Deferred<void> | null; // somebody waits for this entry to leave probando/cerrando
};

export function cupo(max: number, arrancar: (id: string, cambio: (n: number) => void) => Proceso, registrar: (evento: Evento, id: string) => void, opciones: Opciones = {}): Cupo {
  if (!Number.isInteger(max) || max < 1) throw new RangeError(`cupo: max must be a positive integer (got ${String(max)}); set the maximum number of simultaneous worlds, e.g. 4`);
  const ahora = opciones.ahora ?? (() => performance.now());
  const gracia = typeof opciones.graciaMs === "number" && Number.isFinite(opciones.graciaMs) && opciones.graciaMs >= 0 ? opciones.graciaMs : GRACIA_POR_DEFECTO_MS;
  const mapa = new Map<string, Entrada>(); // only for lookups by id; decisions never rely on its iteration order, `seq` does
  let secuencia = 0;

  // A broken logger must never break admission.
  const anotar = (evento: Evento, id: string): void => { try { registrar(evento, id); } catch { /* the log is not the gate */ } };

  // One decision at a time.
  let cola: Promise<unknown> = Promise.resolve();
  function enCola<T>(tarea: () => Promise<T>): Promise<T> {
    const r = cola.then(tarea);
    cola = r.catch(() => {});
    return r;
  }

  const notificar = (e: Entrada): void => { const w = e.espera; e.espera = null; if (w) w.resolve(); };
  const esperarCambio = (e: Entrada): Promise<void> => { if (!e.espera) e.espera = deferred<void>(); return e.espera.promise; };

  function fallar(e: Entrada, err: unknown): void {
    if (e.fallado || e.arrancado) return;
    e.fallado = true;
    e.estado = "cerrando"; // the child may still be alive: it keeps the slot until `salida`
    anotar("fallo", e.id);
    e.ready.reject(err);
    notificar(e);
  }

  function alistar(e: Entrada, puerto: number): void {
    if (e.salio || e.fallado || e.arrancado) return; // a late 'listo' after an exit or a failure changes nothing
    e.arrancado = true;
    e.estado = "vivo";
    e.puerto = puerto;
    e.listoEn = ahora();
    e.vacioDesde = e.listoEn;
    anotar("despertar", e.id);
    e.ready.resolve(puerto);
    notificar(e);
  }

  function salir(e: Entrada): void {
    if (e.salio) return;
    e.salio = true;
    if (mapa.get(e.id) === e) mapa.delete(e.id);
    if (e.arrancado) anotar("dormir", e.id);
    else fallar(e, new Error(`world "${e.id}": the process exited before it was listening`));
    e.estado = "cerrando";
    e.fin.resolve();
    notificar(e);
  }

  function iniciar(id: string): Entrada {
    const e: Entrada = {
      id, seq: ++secuencia, estado: "arrancando", proceso: null, puerto: 0, visitantes: 0, tuvoVisitantes: false,
      listoEn: 0, vacioDesde: 0, arrancado: false, fallado: false, salio: false,
      ready: deferred<number>(), fin: deferred<void>(), espera: null,
    };
    e.ready.promise.catch(() => {}); // each waiter handles its own copy; this one only prevents a stray report
    mapa.set(id, e);
    const cambio = (n: number): void => {
      if (e.salio || !Number.isInteger(n) || n < 0) return;
      if (n > 0) e.tuvoVisitantes = true;
      else if (e.visitantes > 0) e.vacioDesde = ahora(); // a real exit: the age of the emptiness starts now
      e.visitantes = n;
    };
    let p: Proceso;
    try { p = arrancar(id, cambio); } catch (err) {
      e.salio = true; // nothing was started: nothing to wait for
      mapa.delete(id);
      fallar(e, err);
      e.fin.resolve();
      return e;
    }
    e.proceso = p;
    Promise.resolve(p.listo).then((puerto) => alistar(e, puerto), (err) => fallar(e, err));
    Promise.resolve(p.salida).then(() => salir(e), () => salir(e));
    return e;
  }

  const protegido = (e: Entrada): boolean => !e.tuvoVisitantes && ahora() - e.listoEn < gracia;
  const elegible = (e: Entrada): boolean => e.estado === "vivo" && e.visitantes === 0 && !protegido(e);

  /** Ask one candidate to sleep. Its own answer decides: only a true after the exit frees the slot. */
  async function sondear(c: Entrada): Promise<void> {
    c.estado = "probando";
    let ok = false;
    try { ok = (await c.proceso!.dormir()) === true; } catch { ok = false; } // an IPC that fails counts as busy
    if (ok) {
      await c.fin.promise; // `dormir` resolved true: the exit is already here or on its way
      anotar("reciclar", c.id);
    } else if (!c.salio) {
      c.estado = "vivo"; // busy: it stays as it was, its age untouched
      notificar(c);
    }
  }

  /** Runs inside the queue. undefined = the world appeared meanwhile, look it up again. */
  async function decidir(id: string): Promise<Entrada | null | undefined> {
    if (mapa.has(id)) return undefined;
    if (mapa.size >= max) {
      // Oldest emptiness first; each candidate at most once.
      const candidatos = [...mapa.values()].filter(elegible).sort((a, b) => a.vacioDesde - b.vacioDesde || a.seq - b.seq);
      for (const c of candidatos) {
        if (mapa.size < max) break; // a natural exit freed a slot while we were asking
        if (!elegible(c)) continue; // things moved while we waited
        await sondear(c);
      }
      if (mapa.size >= max) { anotar("lleno", id); return null; }
    }
    return iniciar(id);
  }

  async function despertar(id: string): Promise<number | null> {
    for (;;) {
      const e = mapa.get(id);
      if (e) {
        if (e.estado === "vivo") return e.puerto;
        if (e.estado === "arrancando") return e.ready.promise;
        await esperarCambio(e); // probando or cerrando: wait for the answer or the exit, then look again
        continue;
      }
      const r = await enCola(() => decidir(id));
      if (r === null) return null;
      if (r) return r.ready.promise;
    }
  }

  function actual(id: string): number | undefined {
    const e = mapa.get(id);
    return e && e.estado === "vivo" ? e.puerto : undefined;
  }

  return { actual, despertar };
}
