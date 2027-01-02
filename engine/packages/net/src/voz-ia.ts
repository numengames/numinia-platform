// voz-ia (consola-ia story 3, additive wire type 18): a person's voice clip for ONE AI, the one whose bubble they stand in.
// It is NOT the proximity voice (voz.ts, type 11): nobody else hears it. The server relays it to that AI's connection only,
// never decodes it and never keeps it (it passes piece by piece; only a byte counter lives while a clip goes through).
// The audio is always µ-law 16 kHz mono, one byte per sample; a clip is at most VOZIA_CLIP_S seconds. A clip is cut into pieces of
// at most VOZIA_PIEZA_MAX bytes (every message stays under the 1 KiB frame the world accepts), sent in order:
//   page   -> server  [18, flags, ia u16,    µ-law…]   flags: INICIO (1) on the first piece, FIN (2) on the last (one piece has both)
//   server -> the AI  [18, flags, quien u16, µ-law…]   the same piece, with who sent it instead of who it is for
//   the AI -> server  [18, LINEA | codigo<16, quien u16, utf8 text?]   what the AI answers the person who sent the clip
//   server -> page    [18, LINEA | codigo,    ia u16,    utf8 text?]   that answer (codigo < 16), or the world's refusal (codigo >= 16)
// A line is a CODE the page words in its own language (es/en) plus, for «understood», the text the AI made of the voice.
// That text is somebody else's words (the AI's speech engine): the page shows it as plain text and never obeys it (STD-050).

export const VOZIA_TIPO = 18;
export const VOZIA_INICIO = 0x01, VOZIA_FIN = 0x02, VOZIA_LINEA = 0x40;
/** What the AI can say about a clip (codes 0..15). */
export const VOZIA_ENTENDIDO = 0, VOZIA_SIN_OIDO = 1, VOZIA_NO_ENTENDI = 2, VOZIA_FALLO = 3;
/** What the WORLD can say (codes 16..31; an AI cannot send these, the server drops them). */
export const VOZIA_FUERA = 16, VOZIA_LARGO = 17, VOZIA_ORDEN = 18, VOZIA_SIN_VOZ = 19;
export const VOZIA_CODIGO_MUNDO = 16;
/** Longest clip (seconds). A person's page stops by itself at this point and sends it. */
export const VOZIA_CLIP_S = 20;
/** µ-law 16 kHz mono: one byte per sample. */
export const VOZIA_HZ = 16000;
/** Most bytes of audio in one clip (20 s of µ-law at 16 kHz = 320 kB): the server stops forwarding what comes after, the bridge keeps no more. */
export const VOZIA_CLIP_MAX = VOZIA_CLIP_S * VOZIA_HZ;
/** Most bytes of audio in one piece: with the 4-byte header it stays under the 1 KiB frame. */
export const VOZIA_PIEZA_MAX = 960;
/** Most bytes of the text of a line. */
export const VOZIA_TEXTO_MAX = 200;

export type VozIAMensaje =
  | { tipo: "pieza"; inicio: boolean; fin: boolean; entidad: number; datos: Uint8Array }
  | { tipo: "linea"; codigo: number; entidad: number; texto: string };

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8");
const entidadOk = (e: number): boolean => Number.isInteger(e) && e >= 0 && e <= 65535;

/** One piece of a clip. null when it cannot be one (unknown flag, bigger than a piece, empty without FIN). */
export function codificarVozIAPieza(flags: number, entidad: number, datos: Uint8Array): Uint8Array | null {
  if ((flags & ~(VOZIA_INICIO | VOZIA_FIN)) !== 0 || !entidadOk(entidad)) return null;
  if (datos.length > VOZIA_PIEZA_MAX || (datos.length === 0 && (flags & VOZIA_FIN) === 0)) return null;
  const out = new Uint8Array(4 + datos.length);
  out[0] = VOZIA_TIPO; out[1] = flags; out[2] = (entidad >> 8) & 0xff; out[3] = entidad & 0xff; out.set(datos, 4);
  return out;
}
/** A line (code 0..31, text optional, cut to VOZIA_TEXTO_MAX bytes without splitting a character). null for a bad code or entity. */
export function codificarVozIALinea(codigo: number, entidad: number, texto = ""): Uint8Array | null {
  if (!Number.isInteger(codigo) || codigo < 0 || codigo > 31 || !entidadOk(entidad)) return null;
  let t = enc.encode(texto.toWellFormed());
  if (t.length > VOZIA_TEXTO_MAX) { let s = ""; for (const c of texto.toWellFormed()) { if (enc.encode(s + c).length > VOZIA_TEXTO_MAX) break; s += c; } t = enc.encode(s); }
  const out = new Uint8Array(4 + t.length);
  out[0] = VOZIA_TIPO; out[1] = VOZIA_LINEA | codigo; out[2] = (entidad >> 8) & 0xff; out[3] = entidad & 0xff; out.set(t, 4);
  return out;
}
/** Reads any message of this type, whichever way it travels; null when it is none (wrong type, unknown flags, too long, empty piece). */
export function leerVozIA(b: Uint8Array): VozIAMensaje | null {
  if (b.length < 4 || b[0] !== VOZIA_TIPO) return null;
  const f = b[1], entidad = (b[2] << 8) | b[3], cuerpo = b.subarray(4);
  if ((f & VOZIA_LINEA) !== 0) {
    if ((f & 0x80) !== 0 || cuerpo.length > VOZIA_TEXTO_MAX) return null;
    return { tipo: "linea", codigo: f & 0x1f, entidad, texto: dec.decode(cuerpo).toWellFormed() };
  }
  if ((f & ~(VOZIA_INICIO | VOZIA_FIN)) !== 0 || cuerpo.length > VOZIA_PIEZA_MAX || (cuerpo.length === 0 && (f & VOZIA_FIN) === 0)) return null;
  return { tipo: "pieza", inicio: (f & VOZIA_INICIO) !== 0, fin: (f & VOZIA_FIN) !== 0, entidad, datos: cuerpo };
}
/** The messages of a whole clip for the AI `ia`, in order (the first with INICIO, the last with FIN). null when there is no audio or it is longer than VOZIA_CLIP_MAX. */
export function trocearVozIA(ia: number, tramas: readonly Uint8Array[]): Uint8Array[] | null {
  let n = 0; for (const t of tramas) n += t.length;
  if (n === 0 || n > VOZIA_CLIP_MAX) return null;
  const todo = new Uint8Array(n); let i = 0; for (const t of tramas) { todo.set(t, i); i += t.length; }
  const out: Uint8Array[] = [];
  for (let p = 0; p < n; p += VOZIA_PIEZA_MAX) {
    const m = codificarVozIAPieza((p === 0 ? VOZIA_INICIO : 0) | (p + VOZIA_PIEZA_MAX >= n ? VOZIA_FIN : 0), ia, todo.subarray(p, Math.min(n, p + VOZIA_PIEZA_MAX)));
    if (!m) return null;
    out.push(m);
  }
  return out;
}
