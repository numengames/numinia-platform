// voz-qa: the tester's voice, kept by the server while a QA session lasts (MOTOR_QA=1). The page records the microphone in pieces of
// about 30 s and sends each finished piece:
//   POST /qa/voz   the bytes of one finished audio piece (audio/webm, audio/ogg or audio/mp4) as the body;
//                  `x-voz-inicio` = epoch ms at which the page started the piece, `x-voz-segundos` = how long it thinks the piece lasts.
//                  Both are claims: the start is bounded here (never more than VOZ_QA_INICIO_MAX_MS before the arrival, never in the future;
//                  otherwise the arrival time minus the claimed seconds is used) and the seconds are clamped (`segundosDichos`, the same ceiling as a clip: CLIP_QA_SEGUNDOS_MAX in clips-qa.ts).
// The door is subida-qa.ts, shared with clips-qa.ts:
//   - QA mode off → 404 as if the route did not exist (a normal world never keeps a voice);
//   - the page proves who it is with its guest token (401 without a valid one);
//   - only webm / ogg / mp4 audio (415), each up to VOZ_QA_MAX_MB (413), all pieces together up to VOZ_QA_TOTAL_MB (507), the first bytes must
//     look like a webm (EBML), an ogg (OggS) or an mp4 (ftyp) (422); VOZ_QA_A_LA_VEZ at once (503) and ONE at once per network address (429);
//   - the client chooses nothing but the bytes and its two claims: the file name is made here from the (bounded) UTC start time down to the
//     millisecond plus a random suffix, never a path from the client; it goes to <sesiones>/voz/ written under a temporary name and renamed;
//   - one telemetry line `k: "voz"` in sesiones-<day>.jsonl: file name, bytes, kind, the start (UTC, ISO), the seconds, the session id and the
//     device class of that session's entry. Never an IP, a name or a disk path.
// Layers: server only. Pure parts (`vozValida`, `tipoDeVoz`, `inicioAcotado`, `nombreDeVoz`) are exported for tests.
import { segundosDichos } from "./clips-qa.ts";
import { SubidaQA } from "./subida-qa.ts";
import type { ClaseSubidaQA, OpcionesSubidaQA, Remitente } from "./subida-qa.ts";

/** The biggest piece accepted (MB). A piece is ~30 s of speech (a few hundred kB); 8 MB leaves room for a very long piece or a fat codec. limits.json `qa_voz_trozo_max_mb`. */
export const VOZ_QA_MAX_MB = 8;
/** All the voice pieces of a world together (MB): hours of speech fit; past it the server says so instead of filling the disk. limits.json `qa_voz_total_mb`. */
export const VOZ_QA_TOTAL_MB = 1024;
/** Pieces being received at once, all addresses together (each is held whole in memory until checked). */
export const VOZ_QA_A_LA_VEZ = 4;
/** A claimed start older than this (ms) before the arrival is not believed. */
export const VOZ_QA_INICIO_MAX_MS = 10 * 60 * 1000;
export const CARPETA_VOZ = "voz";

export type TipoVoz = "webm" | "ogg" | "mp4";

const RUTA = "/qa/voz";

/** webm = EBML header (1A 45 DF A3); ogg = «OggS»; mp4 = «ftyp» box at byte 4. The content-type must agree. Pure. */
export function vozValida(tipo: TipoVoz, b: Uint8Array): boolean {
  if (tipo === "webm") return b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  if (tipo === "ogg") return b.length >= 4 && b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53;
  return b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
}

/** `webm` / `ogg` / `mp4` from a Content-Type header (parameters such as codecs are ignored), or null. */
export function tipoDeVoz(ct: string | undefined): TipoVoz | null {
  const t = String(ct ?? "").split(";")[0]!.trim().toLowerCase();
  return t === "audio/webm" ? "webm" : t === "audio/ogg" ? "ogg" : t === "audio/mp4" ? "mp4" : null;
}

/** The start of a piece, as epoch ms: the page's claim when it is a number inside [arrival − VOZ_QA_INICIO_MAX_MS, arrival]; otherwise
 *  the arrival minus the (already clamped) seconds. Pure. */
export function inicioAcotado(dicho: unknown, recibidoMs: number, segundos: number): number {
  const n = Number(Array.isArray(dicho) ? dicho[0] : dicho);
  if (typeof dicho !== "undefined" && dicho !== "" && Number.isFinite(n) && n <= recibidoMs && n >= recibidoMs - VOZ_QA_INICIO_MAX_MS) return Math.round(n);
  return Math.round(recibidoMs - segundos * 1000);
}

/** voz-AAAA-MM-DD-HH-MM-SS-mmm-xxxx.webm in UTC, the time being the START of the piece; the suffix keeps two pieces of the same millisecond apart. */
export function nombreDeVoz(inicioMs: number, tipo: TipoVoz, sufijo: string): string {
  const f = new Date(inicioMs), p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `voz-${f.getUTCFullYear()}-${p(f.getUTCMonth() + 1)}-${p(f.getUTCDate())}-${p(f.getUTCHours())}-${p(f.getUTCMinutes())}-${p(f.getUTCSeconds())}-${p(f.getUTCMilliseconds(), 3)}-${sufijo}.${tipo}`;
}

export type QuienVoz = Remitente;
export type OpcionesVozQA = OpcionesSubidaQA & {          // dir = <sesiones folder>/voz; apuntar = Sesiones.voz
  ahora?: () => number;                                   // tests: the clock
};

const claseVoz = (ahora: () => number): ClaseSubidaQA<TipoVoz> => ({
  ruta: RUTA, ficheros: /^voz-.*\.(webm|ogg|mp4)$/,
  topeMB: VOZ_QA_MAX_MB, totalMB: VOZ_QA_TOTAL_MB, alaVez: VOZ_QA_A_LA_VEZ,
  tipo: tipoDeVoz, valido: vozValida,
  recibido(cabeceras) {
    const recibido = ahora(), segundos = segundosDichos(cabeceras["x-voz-segundos"]);
    const inicio = inicioAcotado(cabeceras["x-voz-inicio"], recibido, segundos);
    return { datos: { inicio: new Date(inicio).toISOString(), segundos }, nombre: (tipo, sufijo) => nombreDeVoz(inicio, tipo, sufijo) };
  },
  errores: {
    sinCarpeta: "This server keeps no sessions folder, so it cannot keep QA voice.",
    sinBillete: "Your guest ticket is missing: enter the world before sending voice.",
    tipo: "Send the voice piece as audio/webm, audio/ogg or audio/mp4.",
    grande: (mb) => `A voice piece is at most ${mb} MB.`,
    ocupado: "Other voice pieces are arriving; try again in a few seconds.",
    deUnoEnUno: "One voice piece at a time from your address: wait for the one in flight.",
    vacio: "The voice piece is empty.",
    lleno: (mb) => `The world already holds ${mb} MB of QA voice: take it out of the sessions folder first.`,
    noGuardado: "The server could not keep the voice piece; tell whoever runs it.",
  },
  avisos: {
    carpeta: (log, fallo) => log(`[qa] no puedo usar la carpeta de voz: ${fallo}`),
    noGuardado: (log, fallo) => log(`[qa] no puedo guardar un trozo de voz: ${fallo}`),
    guardado: (log, detalle) => log(`[qa] voz guardada: ${detalle}`),
  },
});

/** `POST /qa/voz`. */
export class VozQA extends SubidaQA<TipoVoz> {
  constructor(o: OpcionesVozQA) { super(claseVoz(o.ahora ?? (() => Date.now())), o); }
}
