// mcp-mundo-voz (IA2): the bridge's voice. `hablar` sends the written line first and then the speech engine's sound, frame
// by frame; a person's «cut» (`alCortar`) stops it.
import { T } from "./fuente.ts";
import type { Cuerpo } from "./index.ts";
import type { BuzonLlamadas } from "./buzon-llamadas.ts";
import { f1, limpia } from "./percepcion.ts";
import { HABLAR_MAX_S, TRAMA_MS, textoPlano, tramasMulaw } from "./voz-ia.ts";
import type { VozTTS } from "./voz-ia.ts";
import { VOZ_MULAW } from "../../net/src/index.ts";

/** Story 5: a person cut this AI while it was thinking: the answer it comes up with within this long (ms) is written but not spoken. */
const CORTE_PENSANDO_MS = 120_000;

/** What the voice needs of the bridge (PuenteMundo passes itself): no keys, no pass. */
export type PuertaVoz = {
  dentro(senal?: AbortSignal): Promise<Cuerpo>;
  decirEscrito(c: Cuerpo, texto: string, canal: unknown): string;
  readonly voz: VozTTS | null;
  readonly ahora: () => number;
  readonly dormir: (ms: number) => Promise<void>;
  readonly cuerpo: Cuerpo | null;
  readonly parado: boolean;
  readonly llamada: number;
  readonly buzon: BuzonLlamadas;
  /** The utterance counter, the one in the air, and when and where a person last cut (documented on PuenteMundo). */
  habla: number; enElAire: number; cortadoMs: number; cortadoEn: number;
};

/** `hablar` (IA2): the words go out EXACTLY as `decir` sends them (bubble + chat line: the accessible twin, always, first) and, when this bridge
 * has a voice, the same words go out as sound: the speech engine's PCM → µ-law 20 ms frames → type-11 uploads, one every TRAMA_MS (50 a second, below
 * the server's VOZ_TRAMAS_S), as a person's microphone sends them; the server forwards them to who is within VOZ_RADIO_M and has this body in
 * view, and nothing else. At most HABLAR_MAX_S seconds per call. One utterance at a time: a new `hablar` (or `parar()` of the bridge, or losing the
 * connection) CUTS the one in the air, which then returns «cortada». The call returns when the speech ends. */
export async function hablar(p: PuertaVoz, a: Record<string, unknown>, senal?: AbortSignal): Promise<string> {
  const c = await p.dentro(senal), texto = textoPlano(String(a.texto));
  const escrito = p.decirEscrito(c, texto, a.canal);
  if (!p.voz) return T`${escrito}, written only: this bridge has no voice engine (plug one in when starting it with --voz-cmd). Same as «decir».`;
  if (p.cortadoMs > p.llamada && p.ahora() - p.cortadoMs < CORTE_PENSANDO_MS) return T`${escrito}, written only: a person in your bubble cut you off while you were thinking this answer, so I do not say it aloud.`;
  const mia = ++p.habla;                              // cuts the utterance that was in the air
  p.enElAire = mia;
  try {
    let tramas: Uint8Array[], cortada: boolean, segundos: number;
    try { ({ tramas, cortada, segundos } = tramasMulaw(await p.voz(texto), HABLAR_MAX_S)); }
    catch (e) { return T`${escrito}, written only: the voice engine failed (${limpia((e as Error).message ?? String(e))}).`; }
    if (senal?.aborted) return escrito; // cancelled while the engine was making the sound: none goes out (the call is not answered)
    if (p.cortadoEn === mia) return T`${escrito}, written only: a person in your bubble cut you off before it sounded.`;
    if (p.habla !== mia) return T`${escrito}. Another sentence started before mine sounded: mine stayed written only.`;
    if (tramas.length === 0) return T`${escrito}, written only: the voice engine returned no sound.`;
    return await hablarTramas(p, c, escrito, tramas, cortada, segundos, mia, senal);
  } finally { if (p.enElAire === mia) p.enElAire = 0; }
}
async function hablarTramas(p: PuertaVoz, c: Cuerpo, escrito: string, tramas: Uint8Array[], cortada: boolean, segundos: number, mia: number, senal?: AbortSignal): Promise<string> {
  const enviadas = await emitirVoz(p, c, tramas, mia, senal);
  if (p.cortadoEn === mia) return T`${escrito}, with voice, but a person in your bubble cut you off at ${f1((enviadas * TRAMA_MS) / 1000)} s of ${f1(segundos)} s: the rest was not said.`;
  const cola = cortada ? T` It was more than ${HABLAR_MAX_S} s: the rest was not said (the written line is complete).` : "";
  if (enviadas < tramas.length) return T`${escrito}, with voice, but it was cut at ${f1((enviadas * TRAMA_MS) / 1000)} s of ${f1(segundos)} s (another sentence, or I left the world).${cola}`;
  return T`${escrito}, with voice (${f1(segundos)} s).${cola}`;
}
/** Send the frames one per TRAMA_MS on the bridge's clock, never in a burst (after a stall it does not catch up: it slips). Returns how many went out. */
async function emitirVoz(p: PuertaVoz, c: Cuerpo, tramas: Uint8Array[], mia: number, senal?: AbortSignal): Promise<number> {
  let toca = p.ahora(), n = 0;
  for (const t of tramas) {
    const falta = toca - p.ahora();
    if (falta > 0) await p.dormir(falta);
    if (senal?.aborted || p.habla !== mia || p.parado || p.cuerpo !== c) break;
    if (!c.s.sendVoice(VOZ_MULAW, t)) break;
    n++; toca = Math.max(toca, p.ahora()) + TRAMA_MS;
  }
  return n;
}

/** Story 5: a person inside the bubble cut this AI («stop talking now»; the world only relays it from inside its bubble). Its voice stops at once (the
 * utterance in the air ends at its next frame, and one still being made is never sent), its brain is told in the mailbox, and an answer that was being
 * thought up for the call the person had cut will not be spoken (its words are still written): a new call lifts that. */
export function alCortar(p: PuertaVoz, c: Cuerpo, quien: number): void {
  if (p.cuerpo !== c || p.parado) return;
  const hablaba = p.enElAire !== 0;
  if (hablaba) p.cortadoEn = p.enElAire;
  p.habla++;
  p.cortadoMs = hablaba ? -1 : p.ahora(); // cut while thinking: the answer that comes is not spoken. Cut while talking: nothing is held back for later
  p.buzon.corte(quien, p.buzon.dentro.get(quien)?.nombre ?? "", hablaba);
}
