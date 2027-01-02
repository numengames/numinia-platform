// voz-qa: in a QA session (the server allows QA mode AND the page has it on) the page records the tester's voice the whole time and sends it
// to the server in pieces (packages/server/src/voz-qa.ts, POST /qa/voz), so it can be transcribed later with the time of every sentence.
// The browser wants a gesture before it gives the microphone: the first click, key or touch of the tester starts it. A visible pill says
// it is recording; tapping it pauses / resumes. No DOM here: the microphone, the recorder, the clock, the timers and fetch are injected,
// so node --test drives it. The pill and the real MediaRecorder live in apps/plaza/voz-qa.ts.
import { tx } from "./idioma.ts";

/** A piece is cut (the recorder stopped and started again, so each file plays alone) every this many seconds. */
export const VOZ_TROZO_S = 30;
/** Pieces waiting to be sent while the server does not answer; past it the oldest is dropped (≈ 10 min of speech). */
export const VOZ_COLA_MAX = 20;
/** A piece that fails is tried once more after this long (ms). */
export const VOZ_REINTENTO_MS = 3000;
/** fetch(keepalive) may carry at most 64 kB: only a piece under this asks for it (the page is going away). */
export const VOZ_KEEPALIVE_MAX = 60_000;

/** The formats we ask MediaRecorder for, best first: opus in webm, then ogg, then mp4 (Safari). Pure given `soporta`. */
export const FORMATOS_VOZ = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"] as const;
export function elegirFormatoVoz(soporta: (t: string) => boolean): string {
  for (const t of FORMATOS_VOZ) { try { if (soporta(t)) return t; } catch { /* a browser that throws on a type does not support it */ } }
  return ""; // the recorder's own default
}

/** The Content-Type the server accepts for what the recorder made (`audio/webm`, `audio/ogg`, `audio/mp4`); video/webm is audio-only here. Pure. */
export function tipoParaServidor(tipo: string): string {
  const t = (tipo.split(";")[0] ?? "").trim().toLowerCase();
  if (t === "audio/webm" || t === "video/webm" || t === "") return "audio/webm";
  if (t === "audio/ogg" || t === "application/ogg") return "audio/ogg";
  if (t === "audio/mp4" || t === "video/mp4" || t === "audio/x-m4a") return "audio/mp4";
  return t;
}

export type TrozoVoz = { blob: Blob; tipo: string; inicioMs: number; duracionS: number };

/** The headers of one upload: the ticket, the type and the two claims (start as epoch ms, seconds with one decimal). Pure. */
export function cabecerasVoz(t: TrozoVoz, billete: string): Record<string, string> {
  return {
    authorization: `Bearer ${billete}`, "content-type": tipoParaServidor(t.tipo || t.blob.type),
    "x-voz-inicio": String(Math.round(t.inicioMs)), "x-voz-segundos": String(Math.round(t.duracionS * 10) / 10),
  };
}

export type ResultadoVozQA = { ok: true; fichero: string; bytes: number } | { ok: false; error: string; status?: number };
export type OpcionesSubirVozQA = {
  fetch: (url: string, init: { method: string; headers: Record<string, string>; body: Blob; keepalive?: boolean }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
  billete: string | null;   // the guest token the page keeps
  base?: string;            // "" = same origin
  esperar?: (ms: number) => Promise<void>; // tests: no real wait before the retry
  reintentar?: boolean;     // one more try after a failure (default true)
  alIrse?: boolean;         // the page is going away: ask fetch for keepalive when the piece is small enough
};

/** Send one piece; once more after VOZ_REINTENTO_MS when it fails (but not when the server said 4xx other than 429: it will not change its mind). Never throws. */
export async function subirVozQA(t: TrozoVoz, o: OpcionesSubirVozQA): Promise<ResultadoVozQA> {
  if (!o.billete) return { ok: false, error: tx("I don't know who you are yet", "aún no sé quién eres") };
  const una = async (): Promise<ResultadoVozQA> => {
    try {
      const r = await o.fetch(`${o.base ?? ""}/qa/voz`, { method: "POST", headers: cabecerasVoz(t, o.billete!), body: t.blob, ...(o.alIrse && t.blob.size <= VOZ_KEEPALIVE_MAX ? { keepalive: true } : {}) });
      const j = (await r.json().catch(() => ({}))) as { fichero?: unknown; bytes?: unknown; error?: unknown };
      if (r.ok && typeof j.fichero === "string") return { ok: true, fichero: j.fichero, bytes: typeof j.bytes === "number" ? j.bytes : t.blob.size };
      return { ok: false, error: typeof j.error === "string" ? j.error : `HTTP ${r.status}`, status: r.status };
    } catch (e) { return { ok: false, error: String((e as Error)?.message ?? e) }; }
  };
  const r = await una();
  if (r.ok || o.reintentar === false) return r;
  if (r.status !== undefined && r.status >= 400 && r.status < 500 && r.status !== 429) return r;
  await (o.esperar ?? ((ms) => new Promise<void>((ok) => setTimeout(ok, ms))))(VOZ_REINTENTO_MS);
  return una();
}

// ---- the controller: when to ask for the microphone, when to cut, what the pill says ----

export type FaseVoz = "espera" | "pidiendo" | "grabando" | "pausa" | "sin-micro" | "apagada" | "fin";
export type EstadoVoz = { fase: FaseVoz; trozos: number; subidos: number; fallados: number };
/** One recorder over a stream: `parar` closes it and gives the bytes (null when nothing was recorded). `instantanea` gives, at once and
 *  without waiting for any event, what has been recorded so far (the page is going away and cannot wait); `descartar` stops the recorder
 *  without caring for the rest. A recorder without them is closed the slow way even when the page leaves. */
export type GrabadorVoz = { empezar(): void; parar(): Promise<{ blob: Blob; tipo: string } | null>; instantanea?(): { blob: Blob; tipo: string } | null; descartar?(): void };
export type OpcionesControlVoz = {
  activa(): boolean;                                                  // QA permitted AND on (re-asked at every gesture and every cut)
  pedirMicro(): Promise<MediaStream | null>;                          // null = denied / no device / no https
  soltarMicro(m: MediaStream): void;                                  // stop its tracks
  vivo?(m: MediaStream): boolean;                                     // false when the browser ended its tracks (a hidden page on a phone)
  grabador(m: MediaStream): GrabadorVoz | null;                       // null = this browser cannot record
  subir(t: TrozoVoz, alIrse: boolean): Promise<ResultadoVozQA>;
  ahora(): number;                                                    // epoch ms (Date.now)
  cada(ms: number, fn: () => void): () => void;                       // repeating timer; returns its cancel
  alCambiar(e: EstadoVoz): void;
  consola?: (linea: string) => void;                                  // `[qa] …` lines for the developer
  trozoS?: number;
};

/** The state machine. `gesto()` is called on every click / key / touch: the first one (with QA on) asks for the microphone and starts. */
export function crearVozQA(o: OpcionesControlVoz) {
  const trozoMs = (o.trozoS ?? VOZ_TROZO_S) * 1000, aviso = o.consola ?? (() => {});
  const e: EstadoVoz = { fase: "espera", trozos: 0, subidos: 0, fallados: 0 };
  let micro: MediaStream | null = null, grab: GrabadorVoz | null = null, inicioMs = 0, parar: (() => void) | null = null;
  let cola: Promise<void> = Promise.resolve(), pendientes = 0, ocupado: Promise<void> = Promise.resolve();
  const poner = (fase: FaseVoz) => { if (e.fase !== fase) { e.fase = fase; o.alCambiar({ ...e }); } };
  const avisar = () => o.alCambiar({ ...e });

  /** Queue one piece for sending (one at a time, in order); a full queue drops its oldest. */
  const enviar = (t: TrozoVoz, alIrse = false) => {
    if (pendientes >= VOZ_COLA_MAX) { e.fallados++; aviso(`[qa] voice: too many pieces waiting, one dropped`); pendientes--; }
    pendientes++;
    cola = cola.then(async () => {
      const r = await o.subir(t, alIrse);
      pendientes--;
      if (r.ok) e.subidos++; else { e.fallados++; aviso(`[qa] voice piece not saved: ${r.error}`); }
      avisar();
    });
  };

  /** Close the piece in progress and queue it. */
  const cerrarTrozo = async (alIrse = false): Promise<void> => {
    const g = grab, desde = inicioMs; grab = null;
    if (!g) return;
    const fin = o.ahora();
    let r: { blob: Blob; tipo: string } | null = null;
    try { r = await g.parar(); } catch { r = null; }
    if (r && r.blob.size > 0) { e.trozos++; enviar({ blob: r.blob, tipo: r.tipo, inicioMs: desde, duracionS: Math.max(0, (fin - desde) / 1000) }, alIrse); }
  };
  const abrirTrozo = () => {
    if (!micro) return;
    const g = o.grabador(micro);
    if (!g) { aviso("[qa] voice: this browser cannot record"); soltar(); poner("sin-micro"); return; }
    try { g.empezar(); } catch (err) { aviso(`[qa] voice: the recorder did not start (${String((err as Error)?.message ?? err)})`); soltar(); poner("sin-micro"); return; }
    grab = g; inicioMs = o.ahora();
  };
  const soltar = () => { parar?.(); parar = null; if (micro) { o.soltarMicro(micro); micro = null; } };
  const serializar = (f: () => Promise<void>): Promise<void> => (ocupado = ocupado.then(f, f));

  const cortar = () => serializar(async () => {
    if (e.fase !== "grabando") return;
    if (!o.activa()) { await cerrarTrozo(); soltar(); poner("apagada"); return; } // QA was switched off: the last piece is kept, nothing more records
    await cerrarTrozo(); abrirTrozo();
  });
  const arrancar = () => serializar(async () => {
    if (e.fase !== "espera" && e.fase !== "pausa" && e.fase !== "sin-micro" && e.fase !== "apagada") return;
    poner("pidiendo");
    let m: MediaStream | null = null;
    try { m = await o.pedirMicro(); } catch { m = null; }
    // Permission may arrive after the tester paused or disabled QA.
    if (!o.activa()) { if (m) o.soltarMicro(m); poner("apagada"); return; }
    if (!m) { aviso("[qa] voice: no microphone (denied or none); not asking again"); poner("sin-micro"); return; }
    micro = m; abrirTrozo();
    if (!grab) return; // abrirTrozo already said why
    parar = o.cada(trozoMs, () => { void cortar(); });
    poner("grabando");
  });

  return {
    get estado(): EstadoVoz { return { ...e }; },
    /** A click, a key or a touch of the tester. Starts the first time (QA on); later ones do nothing. */
    gesto(): Promise<void> { return (e.fase === "espera" || e.fase === "apagada") && o.activa() ? arrancar() : Promise.resolve(); },
    /** The pill: pause (the piece in progress is kept, the microphone is let go) / resume / try again after «no microphone». */
    alternar(): Promise<void> {
      if (e.fase === "grabando") return serializar(async () => { await cerrarTrozo(); soltar(); poner("pausa"); });
      if ((e.fase === "pausa" || e.fase === "sin-micro") && o.activa()) return arrancar();
      return Promise.resolve();
    },
    /** The page is hidden (`alIrse` false: the piece in progress is closed and sent now, a new one starts at once) or going away
     *  (`alIrse` true: the piece is sent with keepalive and the microphone is let go; the pill, if the page comes back, says «paused»). */
    ocultar(alIrse = false): Promise<void> {
      if (alIrse) { // the page is going: nothing may wait for a recorder event, so the piece is what has been recorded up to now, sent at once
        if (e.fase !== "grabando") return Promise.resolve();
        const g = grab, desde = inicioMs; grab = null;
        const r = g?.instantanea?.() ?? null, fin = o.ahora();
        try { g?.descartar?.(); } catch { /* going away anyway */ }
        if (r && r.blob.size > 0) { e.trozos++; enviar({ blob: r.blob, tipo: r.tipo, inicioMs: desde, duracionS: Math.max(0, (fin - desde) / 1000) }, true); }
        soltar(); poner("pausa");
        return Promise.resolve();
      }
      return serializar(async () => {
        if (e.fase !== "grabando") return;
        await cerrarTrozo(); abrirTrozo();
      });
    },
    /** The page is visible again: a microphone the browser took away while it was hidden (phones) is asked for again. */
    volver(): Promise<void> {
      return serializar(async () => {
        if (e.fase !== "grabando" || !micro || !o.vivo || o.vivo(micro)) return;
        await cerrarTrozo(); soltar(); poner("pausa");
      }).then(() => (e.fase === "pausa" && o.activa() ? arrancar() : undefined));
    },
    /** The tester ends the QA: the piece in progress is closed and queued, the microphone is let go, nothing records again (phase «fin»; no gesture restarts it) and the queue is awaited, so the last words reach the server before the end is marked. */
    async terminar(): Promise<void> {
      await serializar(async () => { if (e.fase === "grabando") await cerrarTrozo(); soltar(); poner("fin"); });
      await cola;
    },
    /** Wait until everything queued is sent (tests, and a clean stop). */
    async vaciar(): Promise<void> { await ocupado; await cola; },
  };
}

// ---- ending the QA from the page: a confirm step, then the last voice, then `POST /qa/terminar` ----

export type FaseFin = "reposo" | "confirmar" | "enviando" | "hecho" | "error";
export type OpcionesFinQA = {
  /** What closes the voice (the controller's `terminar`): the last piece is sent and the microphone is let go. */
  cerrarVoz(): Promise<void>;
  /** `POST /qa/terminar` (`subirFinQA`); never throws. */
  enviar(): Promise<{ ok: boolean; status?: number }>;
  alCambiar(f: FaseFin): void;
};

/** Tell the world the QA ended: the guest ticket proves who it is. Never throws. */
export async function subirFinQA(o: { fetch: (url: string, init: { method: string; headers: Record<string, string> }) => Promise<{ ok: boolean; status: number }>; billete: string | null; base?: string }): Promise<{ ok: boolean; status?: number }> {
  if (!o.billete) return { ok: false };
  try { const r = await o.fetch(`${o.base ?? ""}/qa/terminar`, { method: "POST", headers: { authorization: `Bearer ${o.billete}` } }); return { ok: r.ok, status: r.status }; }
  catch { return { ok: false }; }
}

/** The end-of-QA control as a tiny machine: ask → confirm (or cancel) → the voice is closed → the world is told. Asking twice never sends twice; after «hecho» nothing more happens. */
export function crearFinQA(o: OpcionesFinQA) {
  let fase: FaseFin = "reposo";
  const poner = (f: FaseFin) => { if (fase !== f) { fase = f; o.alCambiar(f); } };
  return {
    get fase(): FaseFin { return fase; },
    /** The first press: asks «really?» (after an error it asks again the same way). */
    pedir(): boolean { if (fase !== "reposo" && fase !== "error") return false; poner("confirmar"); return true; },
    cancelar(): boolean { if (fase !== "confirmar" && fase !== "error") return false; poner("reposo"); return true; },
    /** The second press: ends it. Resolves with the final phase («hecho» or «error»). */
    async confirmar(): Promise<FaseFin> {
      if (fase !== "confirmar") return fase;
      poner("enviando");
      try { await o.cerrarVoz(); } catch { /* the voice is best effort: the end is still marked */ }
      let r: { ok: boolean; status?: number } = { ok: false };
      try { r = await o.enviar(); } catch { r = { ok: false }; }
      poner(r.ok ? "hecho" : "error");
      return fase;
    },
  };
}

/** The words of the end control (en + es), by phase. Constants only. */
export function textosFin(f: FaseFin): { boton: string; pregunta: string; si: string; no: string; decir: string } {
  const boton = tx("■ End QA", "■ Terminar QA");
  switch (f) {
    case "confirmar": return { boton, pregunta: tx("End the QA?", "¿Terminar la QA?"), si: tx("Yes, end", "Sí, terminar"), no: tx("No", "No"), decir: tx("End the QA? Press Yes, end to confirm or No to go on.", "¿Terminar la QA? Pulsa Sí, terminar para confirmar o No para seguir.") };
    case "enviando": return { boton, pregunta: tx("Ending…", "Terminando…"), si: "", no: "", decir: tx("Ending the QA.", "Terminando la QA.") };
    case "hecho": return { boton: tx("QA ended", "QA terminada"), pregunta: "", si: "", no: "", decir: tx("QA ended. Thank you.", "QA terminada. Gracias.") };
    case "error": return { boton, pregunta: tx("Could not reach the world. Try again?", "No llego al mundo. ¿Probar otra vez?"), si: tx("Try again", "Probar otra vez"), no: tx("Later", "Luego"), decir: tx("The QA could not be marked as ended: the world did not answer. Try again.", "No se pudo marcar el fin de la QA: el mundo no contesta. Prueba otra vez.") };
    default: return { boton, pregunta: "", si: "", no: "", decir: "" };
  }
}

/** The words of the pill (en + es), by phase. Constants only. */
export function textoPastilla(f: FaseVoz): string {
  switch (f) {
    case "grabando": return tx("● QA voice", "● Voz QA");
    case "pidiendo": return tx("QA voice: asking for the microphone…", "Voz QA: pidiendo el micrófono…");
    case "pausa": return tx("‖ QA voice paused", "‖ Voz QA en pausa");
    case "sin-micro": return tx("QA voice: no microphone", "Voz QA: sin micrófono");
    case "fin": return tx("QA voice ended", "Voz QA terminada");
    default: return "";
  }
}
