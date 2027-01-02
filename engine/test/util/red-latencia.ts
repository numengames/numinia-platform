// A real WebSocket on 127.0.0.1 (port chosen by the system) with latency counted in ticks, not in wall time: every frame really crosses
// the socket, then waits its ticks in a queue. `paso` waits for the socket to deliver before going on, so the same run repeats exactly.
import { once } from "node:events";
import { setImmediate as turno } from "node:timers/promises";
import { WebSocketServer } from "ws";
import type { Instance } from "../../packages/instance/src/index.ts";
import { ClientSession } from "../../packages/client/src/index.ts";
import type { ClientPart } from "../../packages/feature/src/index.ts";
import { webSocketClient } from "../../packages/net/src/index.ts";
import type { Transport } from "../../packages/net/src/index.ts";
import { wsTransport } from "../../packages/server/src/websocket.ts";

/** One direction of one link: frames wait `retardo` ticks and never overtake each other (TCP). */
type Via = { mandadas: number; llegadas: Uint8Array[]; recibidas: number; cola: { en: number; b: Uint8Array }[]; cb: (b: Uint8Array) => void };
const via = (): Via => ({ mandadas: 0, llegadas: [], recibidas: 0, cola: [], cb: () => {} });
/** `retardo` = ticks each way; `atasco` = every 7th tick nothing is delivered for this many ticks, then it all arrives at once. */
export type Red = { retardo: number; atasco?: number };

export async function redLocal(inst: Instance) {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const url = `ws://127.0.0.1:${(server.address() as { port: number }).port}`;
  const enlaces: { subida: Via; bajada: Via; red: Red; cerrar: () => void }[] = [];
  let k = 0;

  async function entra(partes: readonly ClientPart[], red: Red) {
    const subida = via(), bajada = via();
    const llega = once(server, "connection");
    const crudo = webSocketClient(url);
    const [[ws]] = await Promise.all([llega, crudo.opened]);
    const s = wsTransport(ws);
    s.onMessage((b) => subida.llegadas.push(b.slice()));
    crudo.onMessage((b) => bajada.llegadas.push(b.slice()));
    const servidor: Transport = { get sentBytes() { return s.sentBytes; }, send: (b, r) => { bajada.mandadas++; s.send(b, r); }, onMessage: (f) => { subida.cb = f; } };
    const pagina: Transport = { get sentBytes() { return crudo.sentBytes; }, send: (b, r) => { subida.mandadas++; crudo.send(b, r); }, onMessage: (f) => { bajada.cb = f; } };
    const sesion = new ClientSession(pagina, { features: partes, view: { label() {}, bounce() {}, place() {} } });
    inst.connect(servidor);
    enlaces.push({ subida, bajada, red, cerrar: () => { crudo.close(); ws.terminate(); } });
    return sesion;
  }
  async function recoge(cual: "subida" | "bajada") {
    for (const e of enlaces) {
      const v = e[cual];
      for (let i = 0; v.recibidas + v.llegadas.length < v.mandadas; i++) { if (i > 100_000) throw new Error(`the socket lost a frame (${cual})`); await turno(); }
      const atascada = e.red.atasco && k % 7 < e.red.atasco;
      for (const b of v.llegadas.splice(0)) { v.recibidas++; v.cola.push({ en: k + e.red.retardo + (atascada ? e.red.atasco! - (k % 7) : 0), b }); }
    }
  }
  function entrega(cual: "subida" | "bajada") {
    for (const e of enlaces) { const v = e[cual]; while (v.cola.length && v.cola[0].en <= k) v.cb(v.cola.shift()!.b); }
  }
  /** One 50 ms step of the world; `pagina` = what the pages do in it (their own ticks). */
  async function paso(pagina: () => void = () => {}) {
    await recoge("subida"); entrega("subida");
    inst.tick();
    await recoge("bajada"); entrega("bajada");
    pagina();
    k++;
  }
  return { entra, paso, ahora: () => k, cerrar: () => { for (const e of enlaces) e.cerrar(); server.close(); } };
}
