// net: the Transport interface (in-memory pair, WebSocket client) and the life of a connection: close codes, heartbeat, reconnection.
import { MSG } from "./index.ts";

// ---------- transports: WebSocket now, WebTransport later, same interface ----------
export interface Transport {
  send(bytes: Uint8Array, reliable: boolean): void;
  onMessage(cb: (bytes: Uint8Array) => void): void;
  flush?(): void; // only in-memory transports need it
  buffered?(): number; // bytes accepted by send() that have not left yet (the browser's WebSocket says it); the shared screen drops frames over a limit
  readonly sentBytes: number;
}

/** In-memory pair for tests and headless runs: delivery happens when the owner calls flush(). */
export function loopbackPair(): [Transport & { flush(): void }, Transport & { flush(): void }] {
  const make = () => {
    const inbox: Uint8Array[] = [];
    let cb: (b: Uint8Array) => void = () => {};
    const t = {
      peer: null as null | { inbox: Uint8Array[] },
      inbox, sentBytes: 0,
      send(bytes: Uint8Array) { t.sentBytes += bytes.length; t.peer!.inbox.push(bytes); },
      onMessage(f: (b: Uint8Array) => void) { cb = f; },
      flush() { while (inbox.length) cb(inbox.shift()!); },
    };
    return t;
  };
  const a = make(), b = make();
  a.peer = b; b.peer = a;
  return [a, b];
}

/** H7: close code the server sends when the world is full (its ficha `aforo`); the reason reads «lleno <inside>/<aforo>». */
export const CIERRE_LLENO = 4004;
/** t_9cb3f636: the server stopped hearing the page's heartbeat (its connection died without closing): 4005. */
export const CIERRE_SILENCIO = 4005;
/** BP1: the connection could not take what the server sends (its socket stayed over the send-buffer cap for SNAPSHOT_STALL_MS):
 * the server cuts it with 4007 instead of holding snapshots for it in memory. A page that comes back finds a lighter link or a lighter world. */
export const CIERRE_LENTO = 4007;
/** A03-M8: the server closed a connection that sent more frames than its budget. */
export const CIERRE_INUNDACION = 4010;
/** O4a: the server refused this connection because its network address already holds the most connections allowed (MOTOR_MAX_CONN_IP): 4006. The reason says the cap and how to fix it. */
export const CIERRE_TOPE_IP = 4006;
/** U1R: the world's roles took the person out (taken out, banned, members only): never come back by yourself. */
export const CIERRE_ROLES = 4003;
/** U1R: the same person joined again (a reconnection, `?reanudar=1`) and this older connection was let go: it must not reconnect (two windows of one person would otherwise take turns throwing each other out). */
export const CIERRE_REEMPLAZO = 4008; // 4006 is CIERRE_TOPE_IP (O4a)
/** U1R: a page that lost its socket opens the next one with this query parameter: «this is the same person coming back». The server then lets go of
 * any older connection of the same identity at once (no ghost avatar while the old socket's silence is still being counted). */
export const REANUDAR_PARAMETRO = "reanudar";
/** U1R: `url` with the reanudar parameter set (whatever query it already had stays). */
export function conReanudar(url: string): string {
  try { const u = new URL(url); u.searchParams.set(REANUDAR_PARAMETRO, "1"); return u.toString(); } catch { return `${url}${url.includes("?") ? "&" : "?"}${REANUDAR_PARAMETRO}=1`; }
}
/** U1R: server side: is this request (the `url` of the WebSocket upgrade) a reconnection? */
export function esReanudar(url: string | undefined): boolean {
  if (!url) return false;
  try { return new URL(url, "http://x").searchParams.get(REANUDAR_PARAMETRO) === "1"; } catch { return false; }
}

/** t_9cb3f636: how often a page sends its heartbeat; the server calls a page that sent one gone after SILENCIO_MS without hearing
 * anything, or after SILENCIO_OCULTA_MS when the page said it is in a background tab (the browser throttles its timers to one a
 * second, and to one a minute after a few minutes). SILENCIO_MS is long on purpose: a phone or a headset can freeze the page's main
 * thread for several seconds (a big GLB parse, shader compiles on the loading screen, a GC pause, the notification shade, taking the
 * headset off) and that must not throw the player out. The loading screen is not treated apart: this limit simply covers it.
 * The PLAYER notices a dead connection fast on the page's side instead (SERVIDOR_CALLADO_MS, packages/client vigia-servidor.ts). */
export const LATIDO_MS = 400, SILENCIO_MS = 15_000, SILENCIO_OCULTA_MS = 150_000;
/** t_9cb3f636: the page calls the SERVER silent after this long without receiving anything (snapshots come at 10 Hz, a pong every second). */
export const SERVIDOR_CALLADO_MS = 1500;

/** Client side over the standard WebSocket API (browsers and Node >= 22 both have it). */
/** `closed` says the close code and reason (4003 = the world's roles took it out: do not come back by yourself;
 * 4004 = full, CIERRE_LLENO: wait and reload). */
export function webSocketClient(url: string): Transport & { opened: Promise<void>; closed: Promise<{ code: number; reason: string }>; close(): void } {
  const ws = new WebSocket(url);
  ws.binaryType = "arraybuffer";
  // v9: the page may open the socket long before it has a session to listen (the handshake then runs while the view is built):
  // what arrives meanwhile waits here and goes to the first listener, in order (of the snapshots, only the newest), instead of being dropped.
  let cb: ((b: Uint8Array) => void) | null = null;
  const espera: Uint8Array[] = [];
  const t = {
    sentBytes: 0,
    opened: new Promise<void>((ok, ko) => { ws.addEventListener("open", () => ok()); ws.addEventListener("error", () => ko(new Error(`cannot reach ${url}`))); }),
    closed: new Promise<{ code: number; reason: string }>((ok) => ws.addEventListener("close", (ev) => ok({ code: ev.code, reason: ev.reason }))),
    send(bytes: Uint8Array) { if (ws.readyState === 1) { ws.send(bytes as Uint8Array<ArrayBuffer>); t.sentBytes += bytes.length; } },
    buffered: () => ws.bufferedAmount,
    onMessage(f: (b: Uint8Array) => void) { cb = f; for (const b of espera.splice(0)) f(b); },
    close() { ws.close(); },
  };
  ws.addEventListener("message", (ev) => { if (!(ev.data instanceof ArrayBuffer)) return; const b = new Uint8Array(ev.data); if (cb) { cb(b); return; } if (b[0] === MSG.SNAPSHOT) { const i = espera.findIndex((x) => x[0] === MSG.SNAPSHOT); if (i >= 0) espera.splice(i, 1); } espera.push(b); }); // a snapshot is the whole picture: only the newest is worth keeping
  return t;
}
