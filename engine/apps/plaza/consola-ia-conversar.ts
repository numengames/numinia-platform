// consola-ia-conversar (consola-ia story 5): the pure part of the hands-free conversation with the AI whose bubble you are in. No DOM, no microphone, no
// clock of its own (the caller passes the time in ms; the length of a turn is counted in frames of 20 ms, so a test feeds frames and gets the same answer).
// A turn = you speak, you stop, the clip goes to the AI (story 3), its ear turns it into words, its brain answers (text + voice), and the microphone listens again.
//   escuchando → grabando → enviando → pensando → hablando → escuchando …   (`apagada` = no conversation)
//   - The microphone is ignored (nothing is recorded) while a turn is being sent, thought about or spoken: the AI never hears itself, and there is no loop.
//     «Hablando» is also the state the person sees as «silenciado»: its text says your microphone is quiet while it talks.
//   - A turn opens on ARRANQUE_TRAMAS voiced frames in a row (a click is not a turn), keeps PRECARGA_TRAMAS before it (the first syllable is not cut), and closes after
//     SILENCIO_FIN_MS of silence or at the 20 s a clip may last. Less than HABLA_MIN_MS of voice is thrown away (a cough is not a message).
//   - Voiced = the frame's RMS reaches VOZ_RMS, the same level the proximity microphone calls silence (voz.ts SILENCIO; a test pins both to one number).
//   - It ends by itself: you leave the bubble, nobody speaks for REPOSO_MS, the microphone is lost, you press V or you write (the caller says which).
//   - Esc and «Cut»: first they cancel what is in the air (the turn you are recording; or the AI's answer: that is a cut), and only then they end the conversation.
// Memory only: a clip lives here until `trama` hands it over; nothing is kept after.
import { VOZIA_CLIP_MAX, deMulaw } from "../../packages/net/src/index.ts";

/** One frame is this long (ms): the microphone's. */
export const TRAMA_MS = 20;
/** A frame at or above this RMS (0–1, float samples) counts as voice. The same number as `SILENCIO` in voz.ts. */
export const VOZ_RMS = 0.006;
/** Voiced frames in a row that open a turn (60 ms): a click or a knock is not a turn. */
export const ARRANQUE_TRAMAS = 3;
/** Frames kept from before the turn opened (200 ms), put at its head so its first syllable is not lost. */
export const PRECARGA_TRAMAS = 10;
/** Silence (ms) after you spoke that closes the turn. Long enough for a breath between two sentences, short enough that the answer does not feel late. */
export const SILENCIO_FIN_MS = 1200;
/** Silence kept at the end of the clip sent (ms): the rest of the quiet is dropped. */
export const COLA_TURNO_MS = 200;
/** Less voice than this (ms) in a turn and it is thrown away. */
export const HABLA_MIN_MS = 300;
/** Nobody speaks (neither you nor the AI) for this long (ms) while listening: the conversation ends and the microphone closes. N = 5 minutes. */
export const REPOSO_MS = 5 * 60_000;
/** A clip sent and no word back for this long (ms): back to listening (the ear of a long clip takes a few seconds; el reconocedor midió ≈ 1.3× its length). */
export const ENVIO_MAX_MS = 40_000;
/** Its words arrived and no voice follows for this long (ms): it answers in writing only (no voice engine, or it is slow): back to listening. */
export const ESPERA_VOZ_MS = 8_000;
/** Understood, and nothing at all from the AI for this long (ms): back to listening. */
export const PENSANDO_MAX_MS = 90_000;

export type Fase = "apagada" | "escuchando" | "grabando" | "enviando" | "pensando" | "hablando";
/** Why a conversation ended. */
export type Motivo = "usuario" | "salir" | "reposo" | "micro" | "voz" | "escribir";

/** RMS (0–1) of a µ-law frame (the way the page's microphone hands its frames). */
export function rmsDeMulaw(u: Uint8Array): number {
  if (u.length === 0) return 0;
  let s = 0;
  for (const b of u) { const v = deMulaw(b) / 32768; s += v * v; }
  return Math.sqrt(s / u.length);
}

type Turno = { tramas: Uint8Array[]; bytes: number; vozMs: number; silencioMs: number };
type Dentro = {
  ia: number; fase: Exclude<Fase, "apagada">; desde: number; actividad: number;
  previas: Uint8Array[]; racha: number; turno: Turno | null; textoEn: number | null;
};

export function crearConversacion() {
  let d: Dentro | null = null;
  const oyentes = new Set<() => void>();
  const avisar = (): void => { for (const f of [...oyentes]) { try { f(); } catch { /* a listener never breaks the others */ } } };
  const a = (fase: Exclude<Fase, "apagada">, ms: number): void => {
    if (!d) return;
    d.fase = fase; d.desde = ms; d.actividad = ms; d.turno = null; d.racha = 0; d.previas = []; d.textoEn = null;
    avisar();
  };
  const api = {
    /** Start with this AI. false when one is already going (one conversation at a time). */
    empezar(ia: number, ms: number): boolean {
      if (d) return false;
      d = { ia, fase: "escuchando", desde: ms, actividad: ms, previas: [], racha: 0, turno: null, textoEn: null };
      avisar(); return true;
    },
    /** End it. Returns the reason when there was a conversation, else null. Whatever was being recorded is thrown away. */
    terminar(motivo: Motivo): Motivo | null {
      if (!d) return null;
      d = null; avisar(); return motivo;
    },
    activa: (): boolean => d !== null,
    fase: (): Fase => d?.fase ?? "apagada",
    ia: (): number => d?.ia ?? -1,
    /** Seconds of the turn being recorded (0 when none). */
    segundos: (): number => (d?.turno ? (d.turno.bytes / 16000) : 0),
    /** One 20 ms frame of the microphone (µ-law 16 kHz). Returns the clip to send when this frame closed a turn (the caller sends it to `ia()`), else null. */
    trama(u: Uint8Array, ms: number): Uint8Array[] | null {
      if (!d) return null;
      if (d.fase === "escuchando") {
        const voz = rmsDeMulaw(u) >= VOZ_RMS;
        if (voz) d.actividad = ms;
        d.previas.push(u.slice()); if (d.previas.length > PRECARGA_TRAMAS + ARRANQUE_TRAMAS) d.previas.shift();
        d.racha = voz ? d.racha + 1 : 0;
        if (d.racha >= ARRANQUE_TRAMAS) {
          const tramas = d.previas.splice(0); // what came before is its head
          d.turno = { tramas, bytes: tramas.reduce((n, t) => n + t.length, 0), vozMs: d.racha * TRAMA_MS, silencioMs: 0 };
          d.fase = "grabando"; d.desde = ms; d.previas = []; d.racha = 0; avisar();
        }
        return null;
      }
      if (d.fase !== "grabando" || !d.turno) return null; // sending, thinking, talking: the microphone is ignored
      const t = d.turno, voz = rmsDeMulaw(u) >= VOZ_RMS;
      const sitio = VOZIA_CLIP_MAX - t.bytes;
      if (sitio > 0) { const parte = u.length > sitio ? u.slice(0, sitio) : u.slice(); t.tramas.push(parte); t.bytes += parte.length; }
      if (voz) { t.vozMs += TRAMA_MS; t.silencioMs = 0; d.actividad = ms; } else t.silencioMs += TRAMA_MS;
      const lleno = t.bytes >= VOZIA_CLIP_MAX;
      if (t.silencioMs < SILENCIO_FIN_MS && !lleno) return null;
      if (t.vozMs < HABLA_MIN_MS) { a("escuchando", ms); return null; } // a cough: thrown away
      const sobran = Math.max(0, Math.floor((t.silencioMs - COLA_TURNO_MS) / TRAMA_MS)); // drop the quiet at the end, keep a little
      const tramas = sobran > 0 ? t.tramas.slice(0, Math.max(1, t.tramas.length - sobran)) : t.tramas;
      a("enviando", ms);
      return tramas;
    },
    /** Esc: first cancel what is in the air. Returns what it did: `turno` = the recording was thrown away; `espera` = the AI's answer was given up on (the caller also cuts it);
     *  `nada` = there was nothing to cancel (the caller then ends the conversation). */
    cancelar(ms: number): "turno" | "espera" | "nada" {
      if (!d) return "nada";
      if (d.fase === "grabando") { a("escuchando", ms); return "turno"; }
      if (d.fase === "enviando" || d.fase === "pensando" || d.fase === "hablando") { a("escuchando", ms); return "espera"; }
      return "nada";
    },
    /** The AI's voice is sounding here now (the console's `hablando`) or has just stopped (FIN_MS of story 2 without a frame). */
    iaHabla(si: boolean, ms: number): void {
      if (!d) return;
      if (si) { d.actividad = ms; if (d.fase !== "hablando") a("hablando", ms); return; } // it talks over a turn you were making: the microphone is put down
      if (d.fase === "hablando") a("escuchando", ms);
    },
    /** A written line of the AI arrived (its voice may follow). */
    texto(ms: number): void { if (d && d.fase === "pensando") { d.textoEn = ms; d.actividad = ms; } },
    /** What the AI's ear said about the clip sent: words (`entendido`) or anything else. */
    linea(entendido: boolean, ms: number): void {
      if (!d || d.fase !== "enviando") return;
      if (entendido) a("pensando", ms); else a("escuchando", ms);
    },
    /** The timers. Call about once a second. Returns the reason when the conversation ended now. */
    tic(ms: number): Motivo | null {
      if (!d) return null;
      if (d.fase === "enviando" && ms - d.desde >= ENVIO_MAX_MS) a("escuchando", ms);
      else if (d.fase === "pensando" && ((d.textoEn !== null && ms - d.textoEn >= ESPERA_VOZ_MS) || ms - d.desde >= PENSANDO_MAX_MS)) a("escuchando", ms);
      else if (d.fase === "escuchando" && ms - d.actividad >= REPOSO_MS) { d = null; avisar(); return "reposo"; }
      return null;
    },
    alCambiar(f: () => void): () => void { oyentes.add(f); return () => oyentes.delete(f); },
  };
  return api;
}
