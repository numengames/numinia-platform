// cortar-ia (consola-ia story 5, additive wire type 19): a person cuts the AI whose bubble they stand in — «stop talking now».
// Four bytes, no payload, nothing kept:
//   page   -> server  [19, 0, ia u16]      who it is for (the AI whose bubble the person is in)
//   server -> the AI  [19, 0, quien u16]   the same message with who cut it instead of who it is for
// The server relays it only when the sender stands inside that AI's bubble (the bubble's own record decides, never the page) and only to that AI's
// connection: nobody else hears a cut, an AI sends none. The AI's bridge turns it into the stop of its voice and tells its brain it was cut.
// The second byte is reserved (0 today; a reader of this version refuses anything else, so a later flag cannot be misread).

export const CORTARIA_TIPO = 19;
export type CortarIAMensaje = { entidad: number };

const entidadOk = (e: number): boolean => Number.isInteger(e) && e >= 0 && e <= 65535;

/** The message for entity `entidad` (the AI on the way up, the person on the way down). null when it is not a u16. */
export function codificarCortarIA(entidad: number): Uint8Array | null {
  if (!entidadOk(entidad)) return null;
  return Uint8Array.of(CORTARIA_TIPO, 0, (entidad >> 8) & 0xff, entidad & 0xff);
}
/** Reads it, whichever way it travels; null when it is none (wrong type, wrong length, a reserved byte that is not 0). */
export function leerCortarIA(b: Uint8Array): CortarIAMensaje | null {
  if (b.length !== 4 || b[0] !== CORTARIA_TIPO || b[1] !== 0) return null;
  return { entidad: (b[2] << 8) | b[3] };
}
