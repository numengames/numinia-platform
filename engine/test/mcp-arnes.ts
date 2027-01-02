// The harness of the MCP bridge tests: the real bridge over an in-memory world, spoken to in JSON-RPC lines. No network, no model.
import "./en-castellano.ts";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { MARCA_IA } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import { ServidorMcp } from "../packages/agent/src/mcp.ts";
import type { HerramientaMcp } from "../packages/agent/src/mcp.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import burbujaServer from "../features/burbuja/server.ts";
import { crearLlamar } from "../features/llamar/server.ts";

export const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const keeper = (): GuestKeeper => { let t: string | null = null; return { load: () => t, save: (x) => { t = x; } }; };
type Respuesta = { id: unknown; result?: { content: { text: string }[]; isError?: boolean } };
export const hasta = async (cond: () => unknown, ms = 4000) => { const fin = Date.now() + ms; while (!cond() && Date.now() < fin) await espera(10); assert.ok(cond(), "timed out"); };

/** A ServidorMcp on in-memory pipes: what goes in, and every line that comes out. */
export function tuberia(herramientas: () => readonly HerramientaMcp[]) {
  const entrada = new PassThrough(), salida = new PassThrough(), respuestas: Respuesta[] = [], log: string[] = [];
  let resto = "";
  salida.setEncoding("utf8").on("data", (t: string) => {
    resto += t;
    for (let i; (i = resto.indexOf("\n")) >= 0;) { respuestas.push(JSON.parse(resto.slice(0, i))); resto = resto.slice(i + 1); }
  });
  new ServidorMcp({ nombre: "t", version: "0", herramientas, log: (l) => log.push(l) }).escuchar(entrada, salida);
  const mandar = (m: unknown) => { entrada.write(JSON.stringify(m) + "\n"); };
  const mandarJuntas = (ms: unknown[]) => { entrada.write(ms.map((m) => JSON.stringify(m) + "\n").join("")); };
  const llamar = (id: unknown, name: string, args: Record<string, unknown> = {}) => mandar({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
  const cancelar = (requestId: unknown) => mandar({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId, reason: "the person asked" } });
  const de = (id: unknown) => respuestas.find((r) => r.id === id);
  return { mandar, mandarJuntas, llamar, cancelar, de, respuestas, log };
}

export async function montar() {
  const PASE = `cabecera.${b64({ kind: "agent", state: "activa" })}.firma`;
  const inst = new Instance({
    seed: 3, capacity: 8, k: 50, snapshotEvery: 2, puede: (_w, accion) => accion === "construir",
    features: [chatServer, crearObjetos(), burbujaServer, crearLlamar().part],
    identitySign: signer("a-test-guest-key"),
    credencial: (_e, pase) => (pase === PASE ? { id: "ia-a_ada", nombre: `Ada${MARCA_IA}`, ia: true } : null),
  });
  const motor = setInterval(() => inst.tick(), 10);
  const abrir = () => {
    const [servidor, cliente] = loopbackPair();
    let cerrar = (_: { code: number; reason: string }) => {};
    inst.connect(servidor, 0);
    const bombeo = setInterval(() => cliente.flush(), 10);
    return { get sentBytes() { return cliente.sentBytes; }, send: (b: Uint8Array, r: boolean) => cliente.send(b, r), onMessage: (f: (b: Uint8Array) => void) => cliente.onMessage(f),
      opened: Promise.resolve(), closed: new Promise<{ code: number; reason: string }>((ok) => { cerrar = ok; }), close: () => { clearInterval(bombeo); cerrar({ code: 1000, reason: "" }); } };
  };
  const fetchReal = globalThis.fetch;
  globalThis.fetch = (async () => Response.json({ nombre: "Test" })) as typeof fetch;
  const lineas: string[] = [];
  const puente = new PuenteMundo({ url: "wss://test.invalid/ws", id: "ada", pedirPase: async () => ({ ok: true as const, pase: PASE, exp: Math.floor(Date.now() / 1000) + 600 }), mundo: "test", biblioteca: biblioteca.modelos, abrir, log: (l) => lineas.push(l) });
  puente.arrancar();
  await hasta(() => puente.cuerpo?.nombre && puente.cuerpo.dentro() && puente.puedeConstruir, 8000);
  const poner = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  poner(puente.cuerpo!.entidad, 0, 0);
  await espera(150);
  const intenciones: string[] = [];
  const cuerpo = puente.cuerpo!, hacer = cuerpo.hacer.bind(cuerpo);
  const alMandar: ((f: string, v: string) => void)[] = [];
  cuerpo.hacer = (f, v, msg) => { const r = hacer(f, v, msg); if (f === "objetos") intenciones.push(v); for (const a of alMandar) a(f, v); return r; };
  const objetos = () => [...inst.features.allState()].filter(([k]) => k.startsWith("objetos:")).map(([, v]) => v);
  const cierres: (() => void)[] = [];
  const persona = async (x: number, z: number) => {
    const t = inst.join(1), chat = crearCliente();
    const s = new ClientSession(t, { features: [chat.part], identity: keeper() });
    const bombeo = setInterval(() => { t.flush(); s.tick(0, 0); }, 10);
    cierres.push(() => clearInterval(bombeo));
    await hasta(() => s.entity >= 0 && s.who);
    poner(s.entity, x, z);
    await espera(250);
    return { s, chat };
  };
  const cerrarTodo = () => { for (const c of cierres) c(); puente.parar(); clearInterval(motor); globalThis.fetch = fetchReal; };
  return { puente, inst, intenciones, alMandar, objetos, persona, cerrarTodo, mcp: tuberia(() => puente.herramientas()) };
}

/** The few keywords our output schemas use, checked by hand. */
export function validar(e: Record<string, any>, v: unknown, ruta = "$"): string[] {
  const tipos: string[] = Array.isArray(e.type) ? e.type : [e.type];
  const es = (t: string) => t === "null" ? v === null : t === "array" ? Array.isArray(v) : t === "object" ? !!v && typeof v === "object" && !Array.isArray(v) : t === "integer" ? Number.isInteger(v) : typeof v === t;
  if (!tipos.some(es)) return [`${ruta}: ${JSON.stringify(v)} is not ${tipos.join("|")}`];
  if (Array.isArray(e.enum) && !e.enum.includes(v)) return [`${ruta}: ${JSON.stringify(v)} is not one of ${JSON.stringify(e.enum)}`];
  const malos: string[] = [];
  if (Array.isArray(v) && e.items) v.forEach((x, i) => malos.push(...validar(e.items, x, `${ruta}[${i}]`)));
  if (v && typeof v === "object" && !Array.isArray(v) && e.properties) {
    const o = v as Record<string, unknown>;
    for (const r of e.required ?? []) if (!(r in o)) malos.push(`${ruta}.${r}: missing`);
    for (const [k, x] of Object.entries(o)) {
      if (!e.properties[k]) { if (e.additionalProperties === false) malos.push(`${ruta}.${k}: not in the schema`); continue; }
      malos.push(...validar(e.properties[k], x, `${ruta}.${k}`));
    }
  }
  return malos;
}
