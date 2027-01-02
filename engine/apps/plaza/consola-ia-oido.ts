// consola-ia-oido (consola-ia story 2): what the page keeps of the AI's voice so «Listen» can say its last answer again. Pure: no DOM, no audio, no clock of
// its own (the caller passes the time in ms), so a test can feed it frames. It lives in the console's own chunk.
//   - Only the voice of an AI whose bubble you are inside is kept (`abre` on `entras`, `cierra` on `sales`), only its own µ-law frames (what the bridge's
//     `hablar` sends: codec 2, 16 kHz, 20 ms = 320 bytes) and never a stage voice. One answer per AI: the last one.
//   - An answer = the frames of that speaker that follow one another. The bridge sends one frame every 20 ms. Two thresholds, because a busy page stalls
//     (a hole of 0.7-2.6 s inside one answer was measured on a loaded machine): FIN_MS without a frame = the voice is quiet, the answer can be repeated (the
//     light goes back); NUEVA_MS without a frame = the next frame starts a NEW answer and THROWS THE OLD ONE AWAY. Frames in between are appended to the same
//     answer. While frames are still arriving (`hablando`) the answer is live, not yet something to repeat.
//   - At most MAX_S seconds (MAX_TRAMAS frames, ≈ 480 kB) per AI: the rest of a longer answer is not kept (the bridge says at most 20 s per call).
//   - Memory only: nothing leaves the page, nothing goes to disk or to a server; leaving the bubble (or `limpia`) forgets it.
import { VOZ_MULAW } from "../../packages/net/src/index.ts";

/** A voice frame lasts this long. */
export const TRAMA_MS = 20;
/** No frame for this long (ms): the voice is quiet and the answer so far can be repeated. */
export const FIN_MS = 800;
/** No frame for this long (ms): the next frame is a new answer (the old one is dropped). Longer than the stalls measured inside one answer (2.6 s). */
export const NUEVA_MS = 4000;
/** The most audio kept per AI (seconds), and so the most frames. */
export const MAX_S = 30;
export const MAX_TRAMAS = Math.round((MAX_S * 1000) / TRAMA_MS);
/** The largest frame kept (bytes): the net's 700, so nothing odd is stored. */
export const TRAMA_BYTES_MAX = 700;

type Respuesta = { tramas: Uint8Array[]; ultima: number; truncada: boolean };
export type Guardada = { tramas: number; ms: number; truncada: boolean };

export function crearOido() {
  const dentro = new Map<number, Respuesta | null>(); // the AIs whose bubble you are in; the value is their last answer, if any
  const oyentes = new Set<() => void>();
  const avisar = (): void => { for (const f of [...oyentes]) { try { f(); } catch { /* a listener never breaks the others */ } } };
  const viva = (r: Respuesta | null | undefined, t: number): boolean => !!r && t - r.ultima < FIN_MS;
  const api = {
    /** `entras`: from now on this AI's answers are kept. */
    abre(ia: number): void { if (!dentro.has(ia)) dentro.set(ia, null); },
    /** `sales`: its last answer is forgotten. */
    cierra(ia: number): void { if (dentro.delete(ia)) avisar(); },
    /** One voice frame from this speaker, at time `t` (ms). Returns true when it was kept. Ignored: an AI whose bubble you are not in, another codec, an odd size, a stage voice. */
    trama(ia: number, codec: number, bytes: Uint8Array, t: number, escenario = false): boolean {
      if (escenario || codec !== VOZ_MULAW || bytes.length === 0 || bytes.length > TRAMA_BYTES_MAX || !dentro.has(ia)) return false;
      const antes = dentro.get(ia) ?? null, nueva = !antes || t - antes.ultima >= NUEVA_MS;
      const r: Respuesta = nueva || !antes ? { tramas: [], ultima: t, truncada: false } : antes;
      if (nueva) dentro.set(ia, r); // a new answer: the old one is dropped
      r.ultima = t;
      if (r.tramas.length >= MAX_TRAMAS) { r.truncada = true; return false; }
      r.tramas.push(bytes.slice()); // a copy: the net's buffer is reused
      if (nueva) avisar();
      return true;
    },
    /** Frames of this AI are arriving right now (the last one came less than FIN_MS ago): it is talking live. */
    hablando(ia: number, t: number): boolean { return viva(dentro.get(ia), t); },
    /** The answer to repeat: the last complete one, or null while there is none or the AI is still talking. */
    guardada(ia: number, t: number): Guardada | null {
      const r = dentro.get(ia);
      if (!r || r.tramas.length === 0 || viva(r, t)) return null;
      return { tramas: r.tramas.length, ms: r.tramas.length * TRAMA_MS, truncada: r.truncada };
    },
    /** The frames of that answer, in order (same rule as `guardada`). */
    tramas(ia: number, t: number): readonly Uint8Array[] { return api.guardada(ia, t) ? dentro.get(ia)!.tramas.slice() : []; },
    /** When the live answer will count as finished (ms, on the caller's clock), or null when it is not live: the page repaints then. */
    terminaEn(ia: number, t: number): number | null { const r = dentro.get(ia); return r && viva(r, t) ? r.ultima + FIN_MS : null; },
    /** «Cut» (story 5): the answer that was live is over now (what was heard stays for «Listen»; the next frame after NUEVA_MS starts a new one). */
    corta(ia: number, t: number): void { const r = dentro.get(ia); if (r && viva(r, t)) { r.ultima = t - FIN_MS; avisar(); } },
    /** Forget the answer, keep listening for the next. */
    limpia(ia: number): void { if (dentro.get(ia)) { dentro.set(ia, null); avisar(); } },
    /** Bytes kept now (for the tests and the page's probe). */
    bytes: (): number => { let n = 0; for (const r of dentro.values()) for (const f of r?.tramas ?? []) n += f.length; return n; },
    alCambiar(f: () => void): () => void { oyentes.add(f); return () => oyentes.delete(f); },
  };
  return api;
}
