// VOZ1: the page speaks what a nearby AI inhabitant says. The caption is what was always there (the speech bubble over its head, which
// this keeps up for as long as the speech lasts, and the chat line); this adds the browser's own speech synthesis for the AIs' NEAR
// lines only (features/voz-ia/oyente.ts decides: the world's switch is on, the speaker is an AI the server lists, it is not you, the tab
// is visible, it is within 20 m). People's lines never go through here. The device voice cannot be panned (it is outside the audio graph),
// so its distance is the volume (full within 4 m, fading to 30 % at 20 m) times the «Notices» volume. A device with no usable voice (no
// speechSynthesis, no voices, or an utterance that fails without starting twice) is told once and keeps the captions. When the AI's own
// bridge already speaks with voice frames (IA2) the page hears them: the line is then not spoken twice.
// The queue is the engine's voice queue (packages/client/src/voz-cola.ts), a second instance: it ducks the other audio while it speaks.
// Nothing runs while the switch is off: no timer, no listener on speech.
import { audio } from "../../packages/render/src/audio/nucleo.ts";
import { crearColaVoz } from "../../packages/client/src/voz-cola.ts";
import { idiomaActivo, tx } from "../../packages/feature/src/idioma.ts";
import { decidir, textoParaVoz } from "../../features/voz-ia/oyente.ts";
import { BOCADILLO_MS } from "../../features/chat/feature.ts";
import type { Linea } from "../../features/chat/client.ts";

type Sintesis = { speak(u: unknown): void; cancel(): void; getVoices?: () => unknown[]; addEventListener?: (t: string, f: () => void) => void };
type Habla = new (texto: string) => { lang: string; rate: number; volume: number; onstart: (() => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

/** How long the page waits for voice frames of the same AI before it speaks the line itself (the bridge sends the written line first, then the frames). */
export const ESPERA_VOZ_MS = 450;
/** Voice frames from that AI within this many ms mean «it is speaking with its own voice». */
export const VOZ_PROPIA_MS = 1500;
/** The caption (bubble) lasts at least the speech's estimated length, up to this. */
export const SUBTITULO_MAX_MS = 16000;
const MS_POR_LETRA = 75;

export type EstadoVozIA = {
  activa: boolean; capaz: boolean; motivo: string; dichas: number;
  ultimas: { quien: number; texto: string; volumen: number }[];
  omitidas: Record<string, number>;
};

export function montarVozIA(o: {
  chat: { alLlegar(fn: (l: Linea) => void): void };
  esIA(quien: number): boolean;
  /** The world's switch (features/voz-ia/client.ts) AND the person's own setting. */
  activa(): boolean;
  distancia(quien: number): number | null;
  /** The «Notices» volume, 0–1. */
  volumen(): number;
  oculta(): boolean;
  /** Milliseconds since the last voice frame of this speaker reached the page, null = none yet. */
  vozOidaHace(quien: number): number | null;
  /** True when the engine's own «Spoken notices» already reads every chat line aloud (then this stays quiet: no double reading). */
  yaLoDice(): boolean;
  /** Keep the speaker's bubble up (the caption) for `ms`. */
  subtitulo(quien: number, texto: string, ms: number): void;
  /** One line to the person, eyes and ears (a notice; in the headset a line in front of the eyes). */
  avisar(texto: string): void;
  sintesis?: Sintesis | null; Habla?: Habla | null;
  esperar?: (fn: () => void, ms: number) => void;
  ahora?: () => number;
}) {
  const g = globalThis as unknown as { speechSynthesis?: Sintesis; SpeechSynthesisUtterance?: Habla };
  const sint = o.sintesis === undefined ? g.speechSynthesis : o.sintesis, Utt = o.Habla === undefined ? g.SpeechSynthesisUtterance : o.Habla;
  const ahora = o.ahora ?? (() => Date.now()), esperar = o.esperar ?? ((f, ms) => { setTimeout(f, ms); });
  const estado: EstadoVozIA = { activa: false, capaz: !!sint && !!Utt, motivo: !sint || !Utt ? "sin-sintesis" : "", dichas: 0, ultimas: [], omitidas: {} };
  const omitir = (m: string) => { estado.omitidas[m] = (estado.omitidas[m] ?? 0) + 1; };
  let avisoDado = false, fallos = 0, vocesCargadas = false;
  const sinVoz = (motivo: string) => { estado.capaz = false; estado.motivo = motivo; };
  if (sint?.addEventListener) sint.addEventListener("voiceschanged", () => { vocesCargadas = true; if (sint.getVoices && sint.getVoices().length === 0) sinVoz("sin-voces"); else if (estado.motivo === "sin-voces") { estado.capaz = true; estado.motivo = ""; } });
  const quienDe = new Map<string, { quien: number; crudo: string }>(); // line spoken → who said it and the raw text (the bubble's)

  let tic: ReturnType<typeof setInterval> | null = null;
  const cola = crearColaVoz({
    activa: () => o.activa() && !o.oculta() && estado.capaz,
    ahora,
    salida: {
      hablar(texto, alTerminar) {
        const de = quienDe.get(texto), v = de && o.esIA(de.quien) ? (decidir({ tipo: "cerca", esIA: true, tuyo: false, activa: true, oculta: false, distancia: o.distancia(de.quien) }) as { hablar: boolean; volumen?: number }) : null;
        const vol = (v && v.hablar ? v.volumen! : 0) * o.volumen();
        if (!Utt || !sint || vol < 0.01) { alTerminar(); return; } // out of range by now, or the notices volume is at zero: the caption stays
        const u = new Utt(texto); u.lang = idiomaActivo() === "en" ? "en" : "es"; u.rate = 1.05; u.volume = Math.min(1, vol);
        let empezo = false, listo = false;
        const fin = () => { if (!listo) { listo = true; alTerminar(); } };
        u.onstart = () => { empezo = true; fallos = 0; estado.dichas++; if (de) o.subtitulo(de.quien, de.crudo, Math.min(SUBTITULO_MAX_MS, Math.max(BOCADILLO_MS, texto.length * MS_POR_LETRA))); };
        u.onend = () => { if (!empezo && ++fallos >= 2) falla(); fin(); };
        u.onerror = () => { if (!empezo && ++fallos >= 2) falla(); fin(); };
        if (de) { estado.ultimas.push({ quien: de.quien, texto, volumen: Math.round(u.volume * 100) / 100 }); if (estado.ultimas.length > 10) estado.ultimas.shift(); }
        try { sint.speak(u); } catch { fallos++; fin(); }
      },
      parar() { try { sint?.cancel(); } catch { /* the page's voice never breaks the queue */ } },
      duck(a) { try { audio().duck(a); } catch { /* the audio graph may not exist yet */ } },
    },
  });
  const falla = () => {
    sinVoz("sin-voz");
    cola.cortar();
    if (!avisoDado) { avisoDado = true; o.avisar(tx("This device has no voice to read the AI aloud; you will see what it says as captions.", "Este aparato no tiene voz para leer a la IA en voz alta; verás lo que dice como subtítulos.")); }
  };
  const vigilar = () => {
    if (!o.activa() || o.oculta()) { if (cola.estado().hablando || cola.estado().esperan.length) cola.cortar(); }
    cola.tic();
    const e = cola.estado();
    if (!e.hablando && e.esperan.length === 0 && !e.duck && tic) { clearInterval(tic); tic = null; }
  };
  const poner = () => { if (!tic) tic = setInterval(vigilar, 150); }; // runs hidden: voice, it cuts or drains the queue, then stops itself
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", () => { if (o.oculta()) cola.cortar(); });

  o.chat.alLlegar((l) => {
    estado.activa = o.activa();
    const d = decidir({ tipo: l.tipo, esIA: l.tipo === "cerca" && o.esIA(l.quien), tuyo: l.tuyo, activa: estado.activa, oculta: o.oculta(), distancia: l.tipo === "cerca" ? o.distancia(l.quien) : null });
    if (!d.hablar) { if (d.motivo !== "apagada" && d.motivo !== "no-es-ia" && d.motivo !== "no-es-cerca") omitir(d.motivo); return; }
    if (o.yaLoDice()) { omitir("voz-del-motor"); return; }
    const texto = textoParaVoz(l.texto);
    if (!texto) return;
    if (!estado.capaz) { // no voice here: the caption is the path; say so once
      omitir(estado.motivo || "sin-voz");
      if (!avisoDado) { avisoDado = true; o.avisar(tx("This device has no voice to read the AI aloud; you will see what it says as captions.", "Este aparato no tiene voz para leer a la IA en voz alta; verás lo que dice como subtítulos.")); }
      return;
    }
    const llegada = ahora();
    esperar(() => {
      if (!o.esIA(l.quien)) { omitir("se-fue"); return; } // left meanwhile: its number may be someone else's now
      const h = o.vozOidaHace(l.quien);
      if (h !== null && h <= VOZ_PROPIA_MS + (ahora() - llegada)) { omitir("con-voz-propia"); return; } // its own bridge speaks it: not twice
      quienDe.set(texto, { quien: l.quien, crudo: l.texto });
      if (quienDe.size > 20) quienDe.delete(quienDe.keys().next().value as string);
      poner();
      cola.decir(texto, 1);
    }, ESPERA_VOZ_MS);
  });

  /** What a test or an agent reads: `__numinia.vozIA.estado()` (main.ts hands this object over). */
  return { estado: (): EstadoVozIA => ({ ...estado, activa: o.activa(), ultimas: [...estado.ultimas], omitidas: { ...estado.omitidas } }), cortar: () => cola.cortar(), vocesCargadas: () => vocesCargadas };
}
