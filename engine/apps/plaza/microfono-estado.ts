// microfono-estado: the ONE state of the microphone, and its words. voz.ts (the only owner of the capture) sets it; whoever
// shows it (the button, the notice, another panel) reads it here. No DOM, no capture.
import { tx } from "../../packages/feature/src/idioma.ts";

/** cerrado = closed · pidiendo = waiting for the browser's permission · bloqueado = the browser refuses · sin-micro = no device or it
 *  could not be opened · abierto = open, not hearing you · oyendo = hearing you · grabando = open only for a clip to an AI. */
export type EstadoMicrofono = "cerrado" | "pidiendo" | "bloqueado" | "sin-micro" | "abierto" | "oyendo" | "grabando";

let actual: EstadoMicrofono = "cerrado";
const oyentes = new Set<(e: EstadoMicrofono) => void>();

export const estadoMicrofono = (): EstadoMicrofono => actual;

/** Told of every change (not of the current value: read it with `estadoMicrofono()`). Returns the unsubscribe. */
export function alCambiarEstadoMicrofono(f: (e: EstadoMicrofono) => void): () => void { oyentes.add(f); return () => { oyentes.delete(f); }; }

/** Only voz.ts calls this. */
export function ponerEstadoMicrofono(e: EstadoMicrofono): void {
  if (e === actual) return;
  actual = e;
  for (const f of [...oyentes]) { try { f(e); } catch { /* a listener never breaks the others */ } }
}

/** The short name of a state, the same wherever it is shown. */
export function nombreEstadoMicrofono(e: EstadoMicrofono = actual): string {
  switch (e) {
    case "cerrado": return tx("Microphone off", "Micrófono cerrado");
    case "pidiendo": return tx("Asking for permission", "Pidiendo permiso");
    case "bloqueado": return tx("Microphone blocked", "Micrófono bloqueado");
    case "sin-micro": return tx("No microphone", "Sin micrófono");
    case "abierto": return tx("Microphone on", "Micrófono abierto");
    case "oyendo": return tx("It hears you", "Te está oyendo");
    case "grabando": return tx("Recording for the AI", "Grabando para la IA");
  }
}
