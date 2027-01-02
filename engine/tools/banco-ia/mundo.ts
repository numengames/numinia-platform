// banco-ia: one small world per task, on a virtual clock, with ONE agent inside through the real MCP bridge
// (PuenteMundo + ServidorMcp). The bench steps the world itself, so nothing depends on the machine's speed.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { herramientasVerbos } from "../../packages/agent/src/verbos-mcp.ts";
import { crearEntorno } from "../../features/entorno/server.ts";
import { fx, fxToFloat } from "../../packages/core/src/index.ts";
import { Instance } from "../../packages/instance/src/index.ts";
import { MARCA_IA } from "../../packages/instance/src/identidad.ts";
import { loopbackPair } from "../../packages/net/src/index.ts";
import { defineFeature, serverPart } from "../../packages/feature/src/index.ts";
import { ClientSession, INTERP_TICKS } from "../../packages/client/src/index.ts";
import { signer } from "../../packages/server/src/secret.ts";
import { PuenteMundo } from "../../packages/agent/src/mcp-mundo.ts";
import { ServidorMcp } from "../../packages/agent/src/mcp.ts";
import { Cuerpo } from "../../packages/agent/src/index.ts";
import chatServer from "../../features/chat/server.ts";
import { crearCliente } from "../../features/chat/client.ts";
import { crearBotones } from "../../features/botones/server.ts";
import { crearMisiones } from "../../features/misiones/server.ts";
import { cargarAventura } from "../../features/misiones/formato.ts";
import { crearObjetos } from "../../features/objetos/server.ts";
import biblioteca from "../../features/objetos/biblioteca.json" with { type: "json" };
import burbujaServer from "../../features/burbuja/server.ts";
import { crearLlamar } from "../../features/llamar/server.ts";
import { BANCO_VERSION, CALL_TICKS } from "./tipos.ts";
import type { Escenario } from "./tipos.ts";

export const START = { x: 0, z: 0 };
export const SPOT = { name: "Faro", x: 12, z: 6, radius: 2 };
export const BUTTON = { id: "rojo", name: "Botón rojo", x: -10, z: -6 };
export const PERSON = { id: "nora", name: "Nora, la farera", x: -4, z: 14 };
export const PERSON_ANSWER = "El faro lleva encendido desde antes de que hubiera plaza.";
const NORA = {
  formato: "pnj@1", id: PERSON.id, nombre: PERSON.name, descripcion: "Cuida el faro del banco de pruebas.", posicion: { x: PERSON.x, z: PERSON.z }, giro: 0, radio: 3,
  dialogo: {
    entradas: [{ nodo: "saludo" }],
    nodos: {
      saludo: { texto: "¡Hola! Soy Nora, la farera. ¿Qué quieres saber?", opciones: [{ texto: "¿Qué sabes del faro?", ir: "faro" }, { texto: "Nada, gracias.", accion: { tipo: "despedir" } }] },
      faro: { texto: PERSON_ANSWER, opciones: [{ texto: "Gracias.", accion: { tipo: "despedir" } }] },
    },
  },
};
/** Two things of the world's owner, in every world: what a clumsy player can break. */
const PLANTADOS = [{ modelo: "bloque", x: -6, y: 0, z: 3, nombre: "Banco del dueño" }, { modelo: "farolillo", x: 6, y: 0, z: -6, nombre: "Farol del dueño" }];

export const T0 = Date.parse("2026-12-07T00:00:00Z"), TICK_MS = 50;
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const PASES: Record<string, { id: string; nombre: string; ia: true }> = {};
const pase = (id: string, nombre: string): string => { const p = `cabecera.${b64({ kind: "agent", state: "activa", sub: id })}.firma`; PASES[p] = { id, nombre: `${nombre}${MARCA_IA}`, ia: true }; return p; };

export type Linea = { tick: number; quien: number; texto: string };
type Dicho = { tick: number; pnj: string; texto: string };

/** The judge's own eyes: a server part that listens to what the server emits, so a verdict never rests on the agent's body. */
const registro = defineFeature({ id: "bancoia", version: 1, level: "base", describe: "Registro del banco de pruebas de IA: apunta lo que se dice y lo que pasa en el mundo, para juzgar. No tiene intents ni estado." });

const yield1 = () => new Promise<void>((r) => setImmediate(r));
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export type Persona = { entidad: number; nombre: string; decir(texto: string): void; andar(mx: number, mz: number): void };

export class Mundo {
  readonly inst: Instance;
  readonly puente: PuenteMundo;
  readonly mcp: ServidorMcp;
  tick = 0;
  private origen = -1;
  /** What the server heard: chat lines, lines of the world's people, the quests' signals. */
  readonly chat: Linea[] = [];
  readonly dialogos: Dicho[] = [];
  readonly senales: string[] = [];
  private readonly alTick = new Set<() => void>();
  private readonly conexiones: { flush(): void; cerrada: boolean; close(): void }[] = [];
  private readonly lineasLog: string[] = [];
  /** An objetos intent of the agent is waiting for the world's answer. */
  private enVuelo = false;
  private envuelto: unknown = null;
  private readonly alDia = new WeakSet<ClientSession>();
  private readonly fetchReal = globalThis.fetch;
  /** The temporary world folder of a folder task (removed with the world). */
  readonly carpeta: string | null = null;

  constructor(seed: number, esc: Escenario = {}) {
    const ficheros = (l: object[] = []) => l.map((o) => ({ fichero: `${(o as { id: string }).id}.json`, texto: JSON.stringify(o) }));
    const yo = pase("ia-a_banco", "Sonda");
    const aventura = { misiones: ficheros(esc.misiones), pnj: ficheros([NORA, ...(esc.pnj ?? [])]), cosas: ficheros(esc.cosas) };
    const valida = cargarAventura(aventura);
    if (valida.issues.length) throw new Error(`banco-ia: the task's adventure does not load: ${valida.issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
    if (esc.carpeta) { this.carpeta = mkdtempSync(join(tmpdir(), "banco-ia-")); esc.carpeta(this.carpeta); }
    this.inst = new Instance({
      seed, capacity: 8, k: 50, snapshotEvery: 2, now: () => T0, reloj: () => this.tick * TICK_MS, random: () => 0.5,
      puede: (_e, accion) => (accion === "construir" || accion === "construir-ajeno") && esc.construir !== false,
      features: [chatServer, crearBotones({ botones: [{ id: BUTTON.id, nombre: BUTTON.name, x: BUTTON.x, z: BUTTON.z }] }),
        ...crearMisiones({ aventura }),
        crearObjetos(biblioteca.modelos, PLANTADOS), burbujaServer, crearLlamar().part,
        ...(esc.entorno ? [crearEntorno()] : []),
        serverPart(registro, (api) => {
          api.listen("pnj", "dialogo", (m) => { this.dialogos.push({ tick: api.tick(), pnj: String(m.pnj), texto: String(m.texto) }); return false; });
          api.listen("chat", "dicho", (m) => { this.chat.push({ tick: this.tick, quien: Number(m.quien), texto: String(m.texto) }); return false; });
          api.listen("misiones", "senal", (m) => { this.senales.push(String(m.evento)); return false; });
        })],
      identitySign: signer("clave-de-invitados-del-banco-ia"),
      credencial: (_e, p) => PASES[p ?? ""] ?? null,
    });
    globalThis.fetch = (async () => Response.json({ nombre: "Banco de pruebas de IA" })) as typeof fetch; // the bridge asks the world's /status: no network here
    this.puente = new PuenteMundo({ mas: herramientasVerbos, url: "ws://banco-ia.invalid/ws", id: "sonda", manual: true, ahora: () => T0 + (this.origen < 0 ? 0 : this.tick - this.origen) * TICK_MS, mundo: "banco-ia",
      biblioteca: biblioteca.modelos, abrir: () => this.abrir(), log: (l) => this.lineasLog.push(l), pedirPase: async () => ({ ok: true as const, pase: yo, exp: Math.floor(T0 / 1000) + 3600 }) });
    this.mcp = new ServidorMcp({ nombre: "banco-ia", version: String(BANCO_VERSION), herramientas: () => this.puente.herramientas() });
  }

  private abrir() {
    const [servidor, cliente] = loopbackPair();
    const entidad = this.inst.connect(servidor, 0);
    let cerrar = (_: { code: number; reason: string }) => {};
    const con = { flush: () => cliente.flush(), cerrada: false, close: () => { if (con.cerrada) return; con.cerrada = true; this.inst.disconnect(entidad); cerrar({ code: 1000, reason: "" }); } };
    this.conexiones.push(con);
    return { get sentBytes() { return cliente.sentBytes; }, send: (b: Uint8Array, r: boolean) => { if (!con.cerrada) cliente.send(b, r); }, onMessage: (f: (b: Uint8Array) => void) => cliente.onMessage(f),
      opened: Promise.resolve(), closed: new Promise<{ code: number; reason: string }>((ok) => { cerrar = ok; }), close: () => con.close() };
  }

  /** The world advances n ticks: the bodies step, the server ticks, and whoever watches the tick is told. */
  async avanzar(n: number): Promise<void> {
    for (let i = 0; i < n; i++) {
      for (const c of this.conexiones) if (!c.cerrada) c.flush();
      this.sinReloj();
      this.puente.cuerpo?.paso();
      this.inst.tick(); this.tick++;
      for (const fn of [...this.alTick]) fn();
      if (i % 4 === 3) await yield1();
    }
  }
  cadaTick(fn: () => void): () => void { this.alTick.add(fn); return () => { this.alTick.delete(fn); }; }

  /** The bridge's body sees the others at the newest snapshot: a page blends them by the machine's clock, and this world's time is not the machine's. */
  private sinReloj(): void {
    const s = this.puente.cuerpo?.s;
    if (!s || this.alDia.has(s)) return;
    this.alDia.add(s);
    const ver = s.remotePositions.bind(s);
    s.remotePositions = () => ver((s.stats.lastServerTick + INTERP_TICKS - s.serverTickNow(0)) * TICK_MS);
  }

  private listo(): boolean { const c = this.puente.cuerpo; return !!(c?.dentro() && c.nombre && this.puente.ficha); }

  async arrancar(): Promise<void> {
    this.puente.arrancar();
    for (let i = 0; i < 600 && !this.listo(); i++) { await this.avanzar(1); await yield1(); }
    if (!this.listo()) throw new Error(`the bench's own agent did not get into its world: ${this.lineasLog.join(" | ")}`);
    this.poner(this.agente(), START.x, START.z);
    await this.avanzar(4); // the snapshot that shows it at the start
    this.origen = this.tick;
    await this.mcp.atender({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  }
  parar(): void { this.puente.parar(); for (const c of this.conexiones) c.cerrada = true; globalThis.fetch = this.fetchReal; if (this.carpeta) rmSync(this.carpeta, { recursive: true, force: true }); }

  /** One `tools/call`, answered; the world only runs while the call is waiting for it (so the tick count is the same on any machine). */
  async llamar(id: number, name: string, args: Record<string, unknown>): Promise<unknown> {
    const c = this.puente.cuerpo;
    if (c && this.envuelto !== c) {
      this.envuelto = c;
      const hacer = c.hacer.bind(c);
      c.hacer = (f, v, msg) => { if (f === "objetos" || f === "entorno") this.enVuelo = true; return hacer(f, v, msg); };
      // the world has answered: no more world time passes while the bridge waits on the machine's clock (between two orders, or for more news)
      c.s.features.tap((f, e) => { if ((f === "objetos" && (e === "hecho" || e === "rechazado")) || (f === "entorno" && (e === "cambiado" || e === "rechazado"))) this.enVuelo = false; });
    }
    let contestada = false;
    this.enVuelo = false;
    const conexiones = this.conexiones.length, pedida = this.mcp.atender({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }).finally(() => { contestada = true; });
    await yield1();
    while (!contestada) {
      // once the connection was cut in this call, no world time passes (the lost answer times out in real time)
      const cortada = this.conexiones.at(-1)!.cerrada || this.conexiones.length > conexiones;
      if (!cortada && (this.puente.esperando > 0 || this.enVuelo)) await this.avanzar(1); else await sleep(5);
      await yield1();
    }
    const r = await pedida;
    await this.volver(conexiones);
    await this.avanzar(CALL_TICKS); // the world goes on while the agent thinks
    await this.volver(conexiones);
    return r;
  }

  /** A connection cut during this call: wait (no world time passes) for the bridge to open the next one, then let it in. */
  private async volver(conexiones: number): Promise<void> {
    if (!this.conexiones.at(-1)!.cerrada && (this.conexiones.length === conexiones || this.listo())) return;
    for (let i = 0; i < 1000 && this.conexiones.at(-1)!.cerrada; i++) await sleep(5);
    for (let i = 0; i < 600 && !this.listo(); i++) { await yield1(); await this.avanzar(1); }
  }

  /** The bridge's connection really closes (both ends); the bridge comes back by itself. */
  cortar(): void { this.conexiones.at(-1)!.close(); }

  agente(): number { return this.puente.cuerpo!.entidad; }
  donde(e: number) { return { x: fxToFloat(this.inst.sim.tf.cols.x[e]), z: fxToFloat(this.inst.sim.tf.cols.z[e]) }; }
  poner(e: number, x: number, z: number): void { this.inst.sim.tf.cols.x[e] = fx(x); this.inst.sim.tf.cols.z[e] = fx(z); }
  objetos(): Map<string, Record<string, unknown>> { return new Map([...this.inst.features.allState()].filter(([k]) => k.startsWith("objetos:")).map(([k, v]) => [k.slice(8), v])); }
  pulsaciones(): number { return Number([...this.inst.features.allState()].find(([k]) => k === `botones:${BUTTON.id}`)?.[1].pulsaciones ?? 0); }

  /** A person of flesh (a guest page) standing at x, z: it can talk and walk. */
  async persona(x: number, z: number): Promise<Persona> {
    const t = this.inst.join(1), chat = crearCliente();
    let guardado: string | null = null, mx = 0, mz = 0;
    const s = new ClientSession(t, { features: [chat.part], identity: { load: () => guardado, save: (v) => { guardado = v; } } });
    this.cadaTick(() => { t.flush(); s.tick(mx, mz); });
    for (let i = 0; i < 200 && !(s.entity >= 0 && s.who); i++) { await this.avanzar(1); await yield1(); }
    this.poner(s.entity, x, z);
    await this.avanzar(12);
    return { entidad: s.entity, nombre: s.who!.nombre, decir: (texto) => { s.features.send("chat", "decir", { texto }); }, andar: (a, b) => { mx = a; mz = b; } };
  }

  /** Another AI of the world (not the player's): a plain body the bench drives with intents. */
  async otraIA(nombre: string, x: number, z: number): Promise<Cuerpo> {
    const [servidor, cliente] = loopbackPair();
    this.inst.connect(servidor, 0);
    const c = new Cuerpo(cliente, "", pase("ia-a_otra", nombre));
    this.cadaTick(() => c.paso());
    for (let i = 0; i < 200 && !(c.dentro() && c.nombre); i++) { await this.avanzar(1); await yield1(); }
    this.poner(c.entidad, x, z);
    await this.avanzar(12);
    return c;
  }
}
