// clips-qa: the clips a tester records with the Graboso inside a world running in QA mode (MOTOR_QA=1) are kept by the server.
//   POST /qa/clip   the bytes of one finished clip (video/webm or video/mp4) as the body; `x-clip-segundos` says how long the page
//   thinks it is (a claim: clamped, written as such). Nothing records by itself: the tester presses «Grabar» in the world.
// The door (subida-qa.ts, shared with voz-qa.ts) follows the other uploads (subidas.ts) with QA's own rules:
//   - QA mode off → 404 as if the route did not exist (a normal world never takes a clip);
//   - the page proves who it is with its guest token (401 without a valid one); no building permission is asked: a tester may not build;
//   - only webm / mp4 (415), each up to CLIP_QA_MAX_MB (413), all clips together up to CLIPS_QA_TOTAL_MB (507), the first bytes must
//     look like a webm (EBML) or an mp4 (ftyp) (422); CLIPS_QA_A_LA_VEZ at once (503) and ONE at once per network address (429);
//   - the client chooses nothing but the bytes: the file name is made here (UTC time + random suffix, never a path from the client);
//     it goes to <sesiones>/clips/ written under a temporary name and renamed (never half a file);
//   - one telemetry line `k: "clip"` in sesiones-<day>.jsonl: file name, bytes, kind, the seconds the page claimed, the session id,
//     the device class of that session's entry and where the player stood. Never an IP, a name or a disk path.
// Layers: server only. Pure parts (`clipValido`, `nombreDeClip`) are exported for tests.
import { SubidaQA } from "./subida-qa.ts";
import type { ClaseSubidaQA, OpcionesSubidaQA, Remitente } from "./subida-qa.ts";

/** The biggest clip accepted (MB). The Graboso's cap is 60 s at 4 Mbit/s (~30 MB): twice that is room for a better encoder. limits.json `qa_clip_max_mb`. */
export const CLIP_QA_MAX_MB = 64;
/** All the clips of a world together (MB): a QA session of hours fits; past it the server says so instead of filling the disk. limits.json `qa_clips_total_mb`. */
export const CLIPS_QA_TOTAL_MB = 2048;
/** Clips being received at once, all addresses together (each is held whole in memory until checked). */
export const CLIPS_QA_A_LA_VEZ = 2;
/** The page's claim of seconds is clamped to this (the Graboso never goes over 60). */
export const CLIP_QA_SEGUNDOS_MAX = 120;
export const CARPETA_CLIPS = "clips";

export type TipoClip = "webm" | "mp4";

const RUTA = "/qa/clip";

/** webm = EBML header (1A 45 DF A3); mp4 = «ftyp» box at byte 4. The content-type must agree. Pure. */
export function clipValido(tipo: TipoClip, b: Uint8Array): boolean {
  if (tipo === "webm") return b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  return b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
}

/** `webm` / `mp4` from a Content-Type header (parameters such as codecs are ignored), or null. */
export function tipoDeContenido(ct: string | undefined): TipoClip | null {
  const t = String(ct ?? "").split(";")[0]!.trim().toLowerCase();
  return t === "video/webm" ? "webm" : t === "video/mp4" ? "mp4" : null;
}

/** clip-AAAA-MM-DD-HH-MM-SS-xxxx.webm in UTC; the suffix keeps two clips of the same second apart. */
export function nombreDeClip(fecha: Date, tipo: TipoClip, sufijo: string): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `clip-${fecha.getUTCFullYear()}-${p(fecha.getUTCMonth() + 1)}-${p(fecha.getUTCDate())}-${p(fecha.getUTCHours())}-${p(fecha.getUTCMinutes())}-${p(fecha.getUTCSeconds())}-${sufijo}.${tipo}`;
}

/** The seconds a page claims, as a number 0..CLIP_QA_SEGUNDOS_MAX with one decimal; 0 when it is not a number. */
export function segundosDichos(v: unknown): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) ? Math.round(Math.min(CLIP_QA_SEGUNDOS_MAX, Math.max(0, n)) * 10) / 10 : 0;
}

export type QuienClip = Remitente;
export type OpcionesClipsQA = OpcionesSubidaQA;           // dir = <sesiones folder>/clips; apuntar = Sesiones.clip

const CLASE_CLIP: ClaseSubidaQA<TipoClip> = {
  ruta: RUTA, ficheros: /^clip-.*\.(webm|mp4)$/,
  topeMB: CLIP_QA_MAX_MB, totalMB: CLIPS_QA_TOTAL_MB, alaVez: CLIPS_QA_A_LA_VEZ,
  tipo: tipoDeContenido, valido: clipValido,
  recibido: (cabeceras) => ({ datos: { segundos: segundosDichos(cabeceras["x-clip-segundos"]) }, nombre: (tipo, sufijo) => nombreDeClip(new Date(), tipo, sufijo) }),
  errores: {
    sinCarpeta: "This server keeps no sessions folder, so it cannot keep QA clips.",
    sinBillete: "Your guest ticket is missing: enter the world before sending a clip.",
    tipo: "Send the clip as video/webm or video/mp4.",
    grande: (mb) => `A clip is at most ${mb} MB.`,
    ocupado: "Other clips are arriving; try again in a few seconds.",
    deUnoEnUno: "One clip at a time from your address: wait for the one in flight.",
    vacio: "The clip is empty.",
    lleno: (mb) => `The world already holds ${mb} MB of QA clips: take them out of the sessions folder first.`,
    noGuardado: "The server could not keep the clip; tell whoever runs it.",
  },
  avisos: {
    carpeta: (log, fallo) => log(`[qa] no puedo usar la carpeta de clips: ${fallo}`),
    noGuardado: (log, fallo) => log(`[qa] no puedo guardar un clip: ${fallo}`),
    guardado: (log, detalle) => log(`[qa] clip guardado: ${detalle}`),
  },
};

/** `POST /qa/clip`. */
export class ClipsQA extends SubidaQA<TipoClip> {
  constructor(o: OpcionesClipsQA) { super(CLASE_CLIP, o); }
}
