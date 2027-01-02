// inactividad (H1 sleeping worlds, additive wire type 20): a person who has done nothing for a long while is told, alone, that their session
// is about to close, and told again if they act. Three bytes, nothing kept, sent to that one connection only:
//   server -> page  [20, seconds u16]   «this session closes in <seconds> unless you act» (0xFFFF = «cancelled: you acted»)
// The close itself is a WebSocket close with CIERRE_INACTIVO and a reason `inactivo <minutes>` (the page turns it into its message and does NOT reconnect).
// What counts as activity is decided on the server (instance: a real input, or the page's heartbeat saying it saw a key, a click, a touch or a
// controller press); see LATIDO in index.ts. Nothing about the person is carried here.

export const INACTIVO_TIPO = 20;
/** The second and third bytes of a «cancelled» notice. */
export const INACTIVO_CANCELADO = 0xffff;
/** WebSocket close code: the server closed this connection after the world's inactivity limit (MOTOR_INACTIVO_MIN). Never reconnect by itself. */
export const CIERRE_INACTIVO = 4009;

export type InactivoMensaje = { segundos: number } | { cancelado: true };

/** The notice with `segundos` left (capped to a u16 below the cancel mark), or the cancel when null. */
export function encodeInactivo(segundos: number | null): Uint8Array {
  const n = segundos === null ? INACTIVO_CANCELADO : Math.max(0, Math.min(INACTIVO_CANCELADO - 1, Math.round(segundos)));
  return Uint8Array.of(INACTIVO_TIPO, (n >> 8) & 0xff, n & 0xff);
}
/** Reads it; null when it is none (wrong type or length). */
export function decodeInactivo(b: Uint8Array): InactivoMensaje | null {
  if (b.length !== 3 || b[0] !== INACTIVO_TIPO) return null;
  const n = (b[1] << 8) | b[2];
  return n === INACTIVO_CANCELADO ? { cancelado: true } : { segundos: n };
}
