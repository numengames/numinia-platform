// consola-ia-vr-logica (consola-ia story 6): what the wrist panel of a headset shows for the console of an AI's bubble, as pure data (tested in
// node: test/consola-ia-vr.test.ts). The same verbs as the bar on the computer and the phone — Listen, Record / Send / Cancel — and the AI's state in
// one readable line. It exists only while you are inside a bubble: outside one the watch draws no button for it (`relojIA`).
// There is NO «Write» here, on purpose: the text route a headset has (escribir-vr.ts: the system keyboard and a dictation recogniser) writes into the
// PUBLIC chat, not to one AI, and its dictation is the browser's online speech service, which the console never uses for the AI. No keyboard is
// invented: the way to tell the AI something in VR is the voice message (the same one, recorded with the headset's microphone). The panel's own
// note says so, so nobody looks for a dead button. A known limit, listed in docs/extender/consola-ia.md.
// Nothing here decides anything about the world: the panel only asks the console (consola-ia.ts) to do what its own buttons do.
import type { TextosConsola } from "./consola-ia-es.ts";

/** What the panel needs to know, read from the console (consola-ia.ts `estadoVR`). */
export type EstadoConsolaVR = {
  /** Inside a bubble that has a console now. */
  dentro: boolean;
  nombre: string;
  /** The light as words («Atenta», «Pensando…»): what its brain does now. */
  luz: string;
  /** «claude-sonnet-5» or the size class; "" = the AI declared nothing. */
  modelo: string;
  /** An answer said out loud is kept (there is something to repeat). */
  hayRespuesta: boolean;
  /** A kept answer is being said again now. */
  sonando: boolean;
  grabando: boolean;
  /** The microphone is opening (a press in that moment does nothing). */
  iniciando: boolean;
  /** Seconds recorded so far, as the bar writes them, and the most a clip lasts. */
  segundos: string;
  max: number;
  /** The notice of the first time waits for a yes. */
  avisoPendiente: boolean;
  /** What came back or happened, for the eyes («Mensaje enviado…»), "" = nothing. */
  nota: string;
  /** Story 5: the hands-free conversation is on with this AI (the headset's microphone is open), and its state as one sentence («Conversación: te escucho…»). */
  conversando: boolean;
  fase: string;
  /** Story 5: there is something to cut (its voice sounds, its brain is thinking, or the conversation waits for its answer). */
  cortable: boolean;
};

/** What a press asks the console to do (the same verbs as its buttons and keys). */
export type AccionConsolaVR = "escuchar" | "grabar" | "enviar" | "cancelar" | "conversar" | "cortar" | "aceptar-aviso" | "rechazar-aviso";

/** Parity guard (test/consola-ia-vr.test.ts): every `ia-*` action of the Keymap and the wrist verb that stands for it; `null` = no wrist verb, with the reason. A new action of the console cannot be added without a decision here. */
export const ACCIONES_TECLA_VR: Readonly<Record<string, AccionConsolaVR | null>> = {
  "ia-escuchar": "escuchar", "ia-grabar": "grabar", "ia-conversar": "conversar", "ia-cortar": "cortar",
  "ia-escribir": null, // no keyboard in a headset: the voice message takes its place (see the header)
};

export type BotonConsolaVR = { texto: string; accion: AccionConsolaVR; estilo: "accion" | "normal" | "desactivado" };
export type FilaConsolaVR = { id: "estado" | "escuchar" | "voz" | "grabando" | "cancelar" | "conversar" | "cortar" | "fuera"; texto: string; detalle?: string; icono: string; color?: "mal"; boton?: BotonConsolaVR };
export type VistaConsolaVR =
  | { tipo: "filas"; filas: FilaConsolaVR[]; nota: string }
  | { tipo: "aviso"; titulo: string; texto: string; no: BotonConsolaVR; si: BotonConsolaVR };

/** The state in ONE line a person (or a screen reader) reads whole: «Ada · Atenta · Modelo: claude-sonnet-5». */
export function lineaEstadoVR(e: Pick<EstadoConsolaVR, "nombre" | "luz" | "modelo">, t: Pick<TextosConsola, "modelo">): string {
  return [e.nombre, e.luz, e.modelo ? `${t.modelo}: ${e.modelo}` : ""].filter(Boolean).join(" · ");
}

/** The watch's button for the console: `null` = not drawn (you are in no bubble), `false` = drawn, `true` = drawn red (your microphone is open for it: a message or a conversation). */
export const relojIA = (e: Pick<EstadoConsolaVR, "dentro" | "grabando" | "conversando">): boolean | null => (e.dentro ? e.grabando || e.conversando : null);

/** The rows of the panel, by the state. Every row's `texto` is the whole sentence for a screen reader; a button's `texto` is its verb. */
export function vistaConsolaVR(e: EstadoConsolaVR, t: TextosConsola): VistaConsolaVR {
  if (!e.dentro) return { tipo: "filas", filas: [{ id: "fuera", texto: t.vrFuera, icono: "robot" }], nota: "" };
  if (e.avisoPendiente && !e.grabando) {
    return {
      tipo: "aviso", titulo: t.avisoVozTitulo, texto: t.avisoVoz,
      no: { texto: t.cancelarAviso, accion: "rechazar-aviso", estilo: "normal" }, si: { texto: t.aceptar, accion: "aceptar-aviso", estilo: "accion" },
    };
  }
  const filas: FilaConsolaVR[] = [{ id: "estado", texto: lineaEstadoVR(e, t), icono: "robot" }];
  // «Listen» only while there is an answer to repeat (or one sounding, to stop it): no dead button
  if (e.hayRespuesta || e.sonando) {
    filas.push({ id: "escuchar", texto: t.vrUltima, detalle: t.vrUltimaDetalle, icono: "play-fill", boton: { texto: e.sonando ? t.parar : t.escuchar, accion: "escuchar", estilo: "normal" } });
  }
  // «Conversation» (hands free): the headset's microphone stays open and the turns go by themselves. Not while a message is being recorded (the console refuses both at once).
  if (e.conversando) {
    filas.push({ id: "conversar", texto: e.fase || t.convFase.escuchando, icono: "microphone", color: "mal", boton: { texto: t.terminarConv, accion: "conversar", estilo: "accion" } });
  } else if (!e.grabando) {
    filas.push({ id: "conversar", texto: t.vrConversacion, detalle: t.vrConversacionListo, icono: "microphone", boton: { texto: t.conversar, accion: "conversar", estilo: e.iniciando ? "desactivado" : "normal" } });
  }
  // «Cut» only while there is something to cut: no dead button
  if (e.cortable) filas.push({ id: "cortar", texto: t.vrCortar, detalle: t.cortarTitulo, icono: "x", boton: { texto: t.cortar, accion: "cortar", estilo: "accion" } });
  if (e.grabando) {
    filas.push({ id: "grabando", texto: t.grabandoSinTeclas.replace("{seg}", e.segundos).replace("{max}", String(e.max)), icono: "record", color: "mal", boton: { texto: t.enviarGrab, accion: "enviar", estilo: "accion" } });
    filas.push({ id: "cancelar", texto: t.cancelarGrabTitulo, icono: "x", boton: { texto: t.cancelarGrab, accion: "cancelar", estilo: "normal" } });
  } else if (!e.conversando) {
    filas.push({ id: "voz", texto: t.vrVoz, detalle: t.vrVozListo, icono: "microphone", boton: { texto: t.hablar, accion: "grabar", estilo: e.iniciando ? "desactivado" : "accion" } });
  }
  return { tipo: "filas", filas, nota: e.nota || t.vrSinTeclado };
}
