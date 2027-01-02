// consola-ia-logica: what the console of an AI's bubble works out without touching the DOM: the counter, the line of a conversation's turn,
// whether there is something to cut and what the headset's panel reads. consola-ia.ts owns the state and hands it over in a context.
import { luzDe, luzTexto, lineaModelo, type EstadoConsola } from "./consola-ia-nucleo.ts";
import { CLIP_S, contador, type crearGrabacion } from "./consola-ia-grabar.ts";
import type { crearOido } from "./consola-ia-oido.ts";
import type { crearConversacion } from "./consola-ia-conversar.ts";
import type { EstadoConsolaVR } from "./consola-ia-vr-logica.ts";
import type { TextosConsola } from "./consola-ia-es.ts";
import type { IAPublica } from "../../features/ia/feature.ts";

/** 7 → «0:07»: the counter on the Record button. */
export const mmss = (seg: number): string => `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`;

/** No keyboard at hand: a phone (the page's profile) or a headset (the page says so): the lines then name no key. */
export const sinTeclas = (aparato: string | undefined, sinTeclado?: () => boolean): boolean => /^movil/.test(aparato ?? "") || sinTeclado?.() === true;

/** The words of the conversation's turn («te escucho…»); "" for a phase with no line. */
export const textoFase = (fase: string, nombre: string, tt: TextosConsola): string =>
  ({ escuchando: tt.convEscuchando, grabando: tt.convGrabando, enviando: tt.convEnviando, pensando: tt.convPensando, hablando: tt.convHablando } as Record<string, string>)[fase]?.replace("{nombre}", nombre) ?? "";

export type ContextoVoz = {
  /** The clock in ms. */
  ahora(): number;
  oido: Pick<ReturnType<typeof crearOido>, "hablando">;
  /** The AI whose kept answer is being said again, or null. */
  sonandoIa(): number | null;
  ficha(ia: number): IAPublica | null;
  conv: Pick<ReturnType<typeof crearConversacion>, "activa" | "ia" | "fase">;
};

/** Is that AI's voice sounding here now (live, or said again by «Listen»)? */
export const suenaAhora = (c: ContextoVoz, ia: number): boolean => c.oido.hablando(ia, c.ahora()) || c.sonandoIa() === ia;

/** Something to cut: its voice sounds, its brain is thinking, or the conversation waits for its answer. */
export const cortableAhora = (c: ContextoVoz, ia: number): boolean =>
  suenaAhora(c, ia) || c.ficha(ia)?.pensando === true || (c.conv.activa() && c.conv.ia() === ia && (c.conv.fase() === "pensando" || c.conv.fase() === "hablando"));

export type ContextoVR = ContextoVoz & {
  actual(): EstadoConsola | null;
  oido: Pick<ReturnType<typeof crearOido>, "hablando" | "guardada">;
  grab: Pick<ReturnType<typeof crearGrabacion>, "grabando" | "paraQuien" | "estado">;
  idioma(): string | undefined;
  textos(): TextosConsola;
  nombreDe(ia: number, dado: string): string;
  /** The microphone is opening, for a clip or for a conversation. */
  iniciando(): boolean;
  /** The AI the notice of the first time waits for (-1 = none). */
  pidiendoAviso(): number;
  nota(): string;
};

/** Story 6: what the wrist panel of a headset reads (the same facts the bar paints). */
export function estadoVR(x: ContextoVR): EstadoConsolaVR {
  const c = x.actual();
  if (!c) return { dentro: false, nombre: "", luz: "", modelo: "", hayRespuesta: false, sonando: false, grabando: false, iniciando: false, segundos: "0", max: CLIP_S, avisoPendiente: false, nota: "", conversando: false, fase: "", cortable: false };
  const ficha = x.ficha(c.ia), m = lineaModelo(ficha, x.idioma()), envivo = x.oido.hablando(c.ia, x.ahora()), suena = x.sonandoIa() === c.ia, conversa = x.conv.activa() && x.conv.ia() === c.ia;
  return {
    dentro: true, nombre: x.nombreDe(c.ia, c.nombre), luz: luzTexto(luzDe(ficha, envivo || suena), x.idioma()), modelo: m.texto,
    hayRespuesta: x.oido.guardada(c.ia, x.ahora()) !== null, sonando: suena, grabando: x.grab.grabando() && x.grab.paraQuien() === c.ia, iniciando: x.iniciando(),
    segundos: contador(x.grab.estado()?.segundos ?? 0), max: CLIP_S, avisoPendiente: x.pidiendoAviso() === c.ia, nota: x.nota(),
    conversando: conversa, fase: conversa ? textoFase(x.conv.fase(), x.nombreDe(c.ia, c.nombre), x.textos()) : "", cortable: cortableAhora(x, c.ia),
  };
}
