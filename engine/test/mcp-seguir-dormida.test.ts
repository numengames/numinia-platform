// An asleep organization AI follows nobody: `seguir` refuses, and a follow under way stops when the pass that says «dormida»
// arrives. Walking to a point, looking, stopping and answering a call go on as before. Real instance, real bridge, no network.
import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { MARCA_IA } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { STICK_MAX } from "../packages/sim/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { LLAMADA_VENTANA_MS, PuenteMundo } from "../packages/agent/src/mcp-mundo.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente } from "../features/chat/client.ts";

import { ErrorHerramienta } from "../packages/agent/src/mcp.ts";
import { keeper } from "./util/base.ts";

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const SUB = "ia-a_dormida";

/** An in-memory world with the chat, an organization-mode bridge named «Ada · IA» and people who can join and walk. */
async function montar() {
  const pase = (state: string) => `cabecera.${b64({ kind: "agent", state })}.firma`;
  const numinia = { estado: "activa" as "activa" | "dormida", pedidos: 0 };
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [chatServer], identitySign: signer("una-clave-de-invitados-larga"),
    credencial: (_e, p) => (p === pase("activa") || p === pase("dormida") ? { id: SUB, nombre: `Ada${MARCA_IA}`, ia: true } : null) });
  const motor = setInterval(() => inst.tick(), 10);
  let cerrar = (_: { code: number; reason: string }) => {};
  const abrir = () => {
    const [servidor, cliente] = loopbackPair();
    inst.connect(servidor, 0);
    const bombeo = setInterval(() => cliente.flush(), 10);
    return { get sentBytes() { return cliente.sentBytes; }, send: (b: Uint8Array, r: boolean) => cliente.send(b, r), onMessage: (f: (b: Uint8Array) => void) => cliente.onMessage(f),
      opened: Promise.resolve(), closed: new Promise<{ code: number; reason: string }>((ok) => { cerrar = ok; }), close: () => { clearInterval(bombeo); cerrar({ code: 1000, reason: "" }); } };
  };
  const fetchReal = globalThis.fetch;
  globalThis.fetch = (async () => Response.json({ nombre: "La Torre" })) as typeof fetch;
  const lineas: string[] = [];
  const puente = new PuenteMundo({ url: "wss://torre.numinia.world/ws", id: "ada", pedirPase: async () => { numinia.pedidos++; return { ok: true as const, pase: pase(numinia.estado), exp: Math.floor(Date.now() / 1000) + 600 }; }, renovarMs: 200, mundo: "torre", abrir, log: (l) => lineas.push(l) });
  puente.arrancar();
  const fin = Date.now() + 8000;
  while (!(puente.cuerpo?.nombre && puente.cuerpo.dentro() && puente.ficha) && Date.now() < fin) await espera(20);
  assert.ok(puente.cuerpo?.dentro(), lineas.join("\n"));
  const ai = puente.cuerpo!.entidad;
  const poner = (e: number, x: number, z: number) => { inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.z[e] = fx(z); };
  /** Where the SERVER has an entity (metres): the truth, not what a body believes. */
  const donde = (e: number) => ({ x: fxToFloat(inst.sim.tf.cols.x[e]), z: fxToFloat(inst.sim.tf.cols.z[e]) });
  const entre = (a: number, b: number) => { const p = donde(a), q = donde(b); return Math.hypot(p.x - q.x, p.z - q.z); };
  poner(ai, 0, 0);
  const cierres: (() => void)[] = [];
  /** A person at (x, z) who walks where its `palo` says (a stick, like a page): `palo.x = 1` walks +x. */
  const persona = async (x: number, z: number) => {
    const t = inst.join(1 + cierres.length), chat = crearCliente(), palo = { x: 0, z: 0 };
    const s = new ClientSession(t, { features: [chat.part], identity: keeper() });
    let n = 0; // one input per 50 ms, the page's 20 Hz: a faster stick would walk faster than anyone can
    const bombeo = setInterval(() => { t.flush(); if (++n % 5 === 0) s.tick(Math.round(palo.x * STICK_MAX), Math.round(palo.z * STICK_MAX)); }, 10);
    cierres.push(() => clearInterval(bombeo));
    const hasta = Date.now() + 4000;
    while ((s.entity < 0 || !s.who) && Date.now() < hasta) await espera(10);
    poner(s.entity, x, z);
    const nombre = s.who!.nombre;
    // the AI's body hears the person's name from the chat, and sees them where the server has them (a snapshot interpolates after a teleport)
    const visto = () => puente.cuerpo!.s.remotePositions().find((r) => r.id === s.entity);
    for (let i = 0; i < 200 && !(puente.cuerpo!.nombres.has(s.entity) && visto() && Math.hypot(visto()!.x - x, visto()!.z - z) < 0.5); i++) await espera(20);
    return { s, palo, e: s.entity, nombre };
  };
  const herr = (n: string) => puente.herramientas().find((h) => h.name === n)!;
  const usar = async (n: string, a: Record<string, unknown> = {}) => String(await herr(n).ejecutar(a));
  const cerrarTodo = () => { for (const c of cierres) c(); puente.parar(); clearInterval(motor); globalThis.fetch = fetchReal; };
  /** numinia.com changes its mind: resolves once the pass that says so has arrived (renewals every 200 ms). */
  const pasar = async (estado: "activa" | "dormida") => {
    numinia.estado = estado;
    for (let i = 0; i < 300 && puente.estado !== estado; i++) await espera(10);
    assert.equal(puente.estado, estado);
  };
  /** Two more renewals go by: a normal one must not stop anybody. */
  const renovar = async () => { const n = numinia.pedidos + 2; for (let i = 0; i < 300 && numinia.pedidos < n; i++) await espera(10); assert.ok(numinia.pedidos >= n); };
  /** As if somebody had just called it by its name: the window for answering is open. */
  const llamar = () => { (puente as unknown as { llamada: number }).llamada = Date.now(); };
  return { inst, puente, ai, persona, herr, usar, donde, entre, lineas, cerrarTodo, pasar, renovar, llamar };
}

const dormida = (e: unknown) => e instanceof ErrorHerramienta && e.codigo === "DORMIDA" && /no sigo a nadie/.test(e.message) && !/constru/.test(e.message);

test("asleep, `seguir` answers DORMIDA and the body does not move, even right after a call", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const ana = await m.persona(8, 0);
    await m.pasar("dormida");
    const antes = m.donde(m.ai);
    await assert.rejects(m.usar("seguir", { persona: ana.nombre }), dormida);
    m.llamar();
    await assert.rejects(m.usar("seguir", { persona: ana.nombre }), dormida);
    assert.equal(m.puente.cuerpo!.meta, null);
    await espera(500);
    assert.deepEqual(m.donde(m.ai), antes);
  } finally { m.cerrarTodo(); }
});

test("falling asleep while `seguir` waits to be inside the world: it does not follow", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const ana = await m.persona(8, 0);
    const p = m.puente as unknown as { dentro(s?: AbortSignal): Promise<unknown> }, dentro = p.dentro.bind(p);
    p.dentro = async (s) => { const c = await dentro(s); await m.pasar("dormida"); return c; };
    await assert.rejects(m.usar("seguir", { persona: ana.nombre }), dormida);
    assert.equal(m.puente.cuerpo!.meta, null);
  } finally { m.cerrarTodo(); }
});

test("falling asleep while following: it stops at once and a pending `esperar` llegada ends saying why; awake, `seguir` works again but is not resumed", { timeout: 40_000 }, async () => {
  const m = await montar();
  try {
    const ana = await m.persona(18, 0);
    await m.usar("seguir", { persona: ana.nombre });
    await m.renovar();
    assert.equal(m.puente.cuerpo!.meta?.tipo, "seguir", "a normal renewal does not stop an awake AI");
    const espero = m.usar("esperar", { hasta: "llegada", segundos: 20 });
    await m.pasar("dormida");
    assert.equal(m.puente.cuerpo!.meta, null);
    assert.equal(await espero, "Me he dormido (baja atención) y he dejado de seguir: me quedo donde estoy.");
    assert.match(await m.usar("esperar", { hasta: "llegada" }), /Me he dormido/, "asked again, still no «you have arrived»");
    await m.pasar("activa");
    assert.equal(m.puente.cuerpo!.meta, null, "it does not go back to them by itself");
    await m.usar("seguir", { persona: ana.nombre });
    assert.equal((m.puente.cuerpo!.meta as { tipo: string } | null)?.tipo, "seguir");
  } finally { m.cerrarTodo(); }
});

test("falling asleep on the way to a point keeps walking; asleep, `mirar`, `ir_a`, `parar` and answering a call work", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    for (let i = 0; i < 200 && Math.hypot(m.puente.cuerpo!.posicion().x, m.puente.cuerpo!.posicion().z) > 0.5; i++) await espera(20); // the body has heard where it stands
    await m.usar("ir_a", { x: 0, z: 18 });
    await m.pasar("dormida");
    assert.equal(m.puente.cuerpo!.meta?.tipo, "ir");
    assert.match(await m.usar("mirar"), /Estado: dormida.*no sigues a nadie/);
    assert.match(await m.usar("parar"), /^Parada\./);
    await m.usar("ir_a", { x: 0, z: 3 });
    assert.match(await m.usar("esperar", { hasta: "llegada", segundos: 20 }), /Has llegado/);
    m.llamar();
    assert.match(await m.usar("decir", { texto: "aquí estoy" }), /^Dicho/);
  } finally { m.cerrarTodo(); }
});

test("asleep, `ir_a` to a person needs a call in the last minute; to a point it does not, and awake neither does", { timeout: 30_000 }, async () => {
  const m = await montar();
  try {
    const ana = await m.persona(8, 0);
    assert.match(await m.usar("ir_a", { persona: ana.nombre }), /^Voy /, "awake: no call needed");
    await m.usar("parar");
    await m.pasar("dormida");
    const sinLlamada = (e: unknown) => e instanceof ErrorHerramienta && e.codigo === "DORMIDA_SIN_LLAMADA" && /voy hasta alguien/.test(e.message);
    await assert.rejects(m.usar("ir_a", { persona: ana.nombre }), sinLlamada);
    assert.equal(m.puente.cuerpo!.meta, null, "it did not start walking");
    m.llamar();
    assert.match(await m.usar("ir_a", { persona: ana.nombre }), /^Voy /, "just called: it may come");
    await m.usar("parar");
    (m.puente as unknown as { llamada: number }).llamada = Date.now() - LLAMADA_VENTANA_MS - 1;
    await assert.rejects(m.usar("ir_a", { persona: ana.nombre }), sinLlamada, "the minute is over");
    await m.usar("ir_a", { x: 0, z: 3 });
    assert.equal((m.puente.cuerpo!.meta as { tipo: string } | null)?.tipo, "ir", "a point needs no call");
  } finally { m.cerrarTodo(); }
});

test("the description of `seguir` says what sleep does", () => {
  const p = new PuenteMundo({ url: "wss://torre.numinia.world/ws", id: "ada", pedirPase: async () => ({ ok: false as const, motivo: "red" as const, texto: "" }) });
  assert.match(p.herramientas().find((h) => h.name === "seguir")!.description, /Dormida no sigues a nadie; si te duermes, paras\./);
});
