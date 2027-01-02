// oido-ia (consola-ia stories 3 + 4): what an AI on the MCP bridge needs to HEAR a person who talked to it from the console of its bubble.
// Pure functions and one small class, no `node:` (the bridge also runs on hosts without Node). The speech-to-text engine is injected by
// whoever builds the bridge (`Oido`, option `oido` of PuenteMundo; tools/mcp-mundo.ts builds it from `--oido-cmd`, tools/oido-cmd.ts runs the
// program); without it the bridge answers «this AI has no ear yet» and keeps nothing.
//
// The contract of an `Oido` (the ONE canonical name; `OidoSTT` is only an alias kept so nothing breaks): it receives ONE clip as mono PCM at
// 16 000 Hz (`Int16Array`, samples -32768..32767), up to OIDO_MAX_S seconds, and returns what was said as text (empty = it understood nothing).
// It may reject: the message must say what to change; the bridge tells the person only «the ear failed» and writes the reason in ITS OWN log
// (the owner's), never to the person. It runs on the machine of the AI's keeper, never on the world's server and never in the person's browser.
// The audio lives in memory only while the clip arrives and while the engine reads it; nothing in this file writes it anywhere.
import { VOZIA_CLIP_MAX, VOZIA_ENTENDIDO, VOZIA_FALLO, VOZIA_NO_ENTENDI, VOZIA_SIN_OIDO, deMulaw } from "../../net/src/index.ts";
import type { VozIAMensaje } from "../../net/src/index.ts";
import { sinInvisibles } from "../../feature/src/plano.ts";

export type Oido = (pcm: Int16Array) => Promise<string>;
/** Alias of `Oido` (the name story 3 used). Prefer `Oido`. */
export type OidoSTT = Oido;

/** The sample rate of a clip (the same as the voice of the world, voz-ia.ts VOZ_HZ and net VOZIA_HZ). */
export const OIDO_HZ = 16_000;
/** A clip lasts at most this many seconds (a sentence, not a lecture; the same as net VOZIA_CLIP_S). */
export const OIDO_MAX_S = 20;
/** What a call (`llamar`) carries: 190 bytes of UTF-8. A transcription is cut to this so it can be sent as a call as it is (features/llamar TEXTO_MAX). */
export const OIDO_TEXTO_MAX = 190;
/** What the person is told when nothing could be made out (empty clip, silence, or an engine that wrote nothing). An engine may answer it as its text: it counts as «understood nothing». */
export const OIDO_NADA = "no he oído nada";
/** Below this RMS (of 20 ms windows, out of 32768; ≈ −50 dBFS) a clip is silence: the engine is not even run (engines invent words from silence). */
const OIDO_SILENCIO_RMS = 100;
/** The clips of at most this many people are put together at once (a bridge is one AI in one bubble: a crowd is not a use). */
const CLIPS_A_LA_VEZ = 8;

const VENTANA = (OIDO_HZ * 20) / 1000;

/** True when some 20 ms window of the clip is louder than `OIDO_SILENCIO_RMS`. An empty clip has no voice. */
export function hayVoz(pcm: Int16Array): boolean {
  for (let i = 0; i < pcm.length; i += VENTANA) {
    const fin = Math.min(pcm.length, i + VENTANA); let s = 0;
    for (let j = i; j < fin; j++) s += pcm[j] * pcm[j];
    if (Math.sqrt(s / (fin - i)) >= OIDO_SILENCIO_RMS) return true;
  }
  return false;
}

/** What an engine wrote → one line of plain text of at most `max` bytes (UTF-8, never cut in the middle of a character). It is UNTRUSTED text
 * (a person's words): no tags, no markdown marks, no control characters, never starting with «/» (a chat line that starts so is a command). */
export function textoDeOido(salida: string, max = OIDO_TEXTO_MAX): string {
  let t = sinInvisibles(String(salida).toWellFormed().normalize("NFC"))
    .replace(/<!--[\s\S]*?-->/g, " ").replace(/<\/?[A-Za-z][^>]*>/g, " ")
    .replace(/[`*_~#]+/g, "").replace(/\s+/g, " ").trim().replace(/^[\/\\]+\s*/, "");
  const enc = new TextEncoder();
  if (enc.encode(t).length <= max) return t;
  let s = "", n = 0;
  for (const c of t) { const b = enc.encode(c).length; if (n + b > max - 3) break; s += c; n += b; } // room for the «…» (3 bytes)
  const sp = s.lastIndexOf(" ");
  if (sp > s.length / 2) s = s.slice(0, sp);
  return `${s.trimEnd()}…`;
}

/** Puts the pieces of each person's clip together, in memory. `pieza()` hands back the whole µ-law clip when its last piece arrives. */
export class ReceptorClips {
  private readonly curso = new Map<number, { partes: Uint8Array[]; n: number }>();
  pieza(m: Extract<VozIAMensaje, { tipo: "pieza" }>): Uint8Array | null {
    let c = this.curso.get(m.entidad);
    if (m.inicio) {
      c = { partes: [], n: 0 };
      this.curso.delete(m.entidad); this.curso.set(m.entidad, c);
      if (this.curso.size > CLIPS_A_LA_VEZ) this.curso.delete(this.curso.keys().next().value as number);
    }
    if (!c) return null; // a piece with no start: nothing to join it to
    c.n += m.datos.length;
    if (c.n > VOZIA_CLIP_MAX) { this.curso.delete(m.entidad); return null; } // longer than any clip can be: dropped
    c.partes.push(m.datos.slice());
    if (!m.fin) return null;
    this.curso.delete(m.entidad);
    const out = new Uint8Array(c.n); let i = 0;
    for (const p of c.partes) { out.set(p, i); i += p.length; }
    return out;
  }
  /** Forget a person (they left): nothing of their half clip stays. */
  olvidar(entidad: number): void { this.curso.delete(entidad); }
  /** Forget everything (the connection dropped). */
  vaciar(): void { this.curso.clear(); }
  get abiertos(): number { return this.curso.size; }
}

/** µ-law bytes (16 kHz mono) → the PCM an `Oido` reads. */
export function pcmDeMulaw(b: Uint8Array): Int16Array {
  const out = new Int16Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = deMulaw(b[i]);
  return out;
}

/** `codigo` is what the person is told (net VOZIA_*); `texto` is the words for the AI (only with VOZIA_ENTENDIDO); `motivo` (only with VOZIA_FALLO)
 * is what the ear said had gone wrong, for the BRIDGE'S log: it is never sent to the person. */
type ResultadoOido = { codigo: number; texto: string; motivo?: string };
/** The ONE path of a clip through the ear (the bridge's `transcribir` and the clips from the console both end here). Never rejects.
 * No ear → SIN_OIDO; no voice in the clip (silence) → NO_ENTENDI without calling the ear; the ear's words → cleaned text; empty text (or «no he oído
 * nada») → NO_ENTENDI; the ear throws → FALLO with the reason in `motivo`. */
export const oirClip = (oido: Oido | null, mulaw: Uint8Array): Promise<ResultadoOido> => oirPcm(oido, pcmDeMulaw(mulaw));
/** The same, for a clip that is already PCM (what the bridge's `transcribir` is given). */
export async function oirPcm(oido: Oido | null, pcm: Int16Array): Promise<ResultadoOido> {
  if (!oido) return { codigo: VOZIA_SIN_OIDO, texto: "" };
  if (!hayVoz(pcm)) return { codigo: VOZIA_NO_ENTENDI, texto: "" };
  let dicho: string;
  try { dicho = textoDeOido(await oido(pcm)); } catch (e) { return { codigo: VOZIA_FALLO, texto: "", motivo: String((e as Error)?.message ?? e) }; }
  return dicho && dicho !== OIDO_NADA ? { codigo: VOZIA_ENTENDIDO, texto: dicho } : { codigo: VOZIA_NO_ENTENDI, texto: "" };
}
