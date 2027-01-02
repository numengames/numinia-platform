// An inhabitant that builds many pieces in a row never goes mute: a real server on a real port, the real brain loop (mente.ts),
// only the model is a fake one that proposes the tool calls.
import "./en-castellano.ts";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startServer } from "../packages/server/src/server.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Guion, HZ } from "../packages/agent/src/guion.ts";
import { Mente, ACCIONES_MAX } from "../packages/agent/src/mente.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import { Topes, type Llamada } from "../packages/agent/src/cerebro.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { webSocketClient } from "../packages/net/src/index.ts";
import type { Resultado } from "../packages/agent/src/obra.ts";
import chatServer from "../features/chat/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import biblioteca from "../features/objetos/biblioteca.json" with { type: "json" };
import { hasta } from "./util/base.ts";
import { carpeta } from "./util/tmp.ts";

const PUERTO = Number(process.env.PUERTO_PRUEBA ?? 0);
const SECRETO = "s".repeat(48);
const LIA = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `porPersona`: the inhabitant builds on behalf of the person who asks (habitante@1 `cerebro.obraPorPersona`). */
async function mundo(porPersona = 0) {
  const h: Habitante = { ...LIA, cerebro: { ...LIA.cerebro!, ...(porPersona ? { obraPorPersona: porPersona } : {}) } };
  const aventura = join(carpeta("mente-seguida-"), "aventura");
  mkdirSync(join(aventura, "habitantes"), { recursive: true });
  writeFileSync(join(aventura, "habitantes", "lia.json"), JSON.stringify(h));
  const srv = await startServer({ port: PUERTO, host: "127.0.0.1", statsMs: 60_000, features: [chatServer, crearObjetos()], aventura, agentes: SECRETO, construir: "todos", secret: "una-clave-de-prueba-larga", aparicion: { x: 0, z: 0, radio: 1 }, log: () => {}, version: "prueba" });
  const url = `ws://127.0.0.1:${srv.port}/ws`;
  const tp = webSocketClient(url), tl = webSocketClient(url);
  await Promise.all([tp.opened, tl.opened]);
  const persona = new ClientSession(tp, { identity: { load: () => null, save: () => {} } });
  const c = new Cuerpo(tl, emitirAgente((t) => createHmac("sha256", SECRETO).update(t).digest("hex").slice(0, 24), h.id, today()));
  const g = new Guion(c, h);
  let propuesta: Llamada[] = [];
  const mente = new Mente({ guion: g, topes: new Topes(), biblioteca: biblioteca.modelos, cerebro: { nombre: "fake", async pensar() { return { texto: "", acciones: propuesta, uso: { entrada: 0, salida: 0, cache: 0 } }; } } });
  const hechos: Resultado[] = [], actuar = mente.actuar.bind(mente);
  mente.actuar = async (...a) => { const r = await actuar(...a); hechos.push(...r); return r; };
  const reloj = setInterval(() => { g.paso(); persona.tick(0, 0); }, 1000 / HZ);
  await hasta(() => c.nombre && c.dentro() && persona.who && c.nombres.get(persona.entity) && mente.construye);
  /** One order: the model answers it with these calls; returns what each one came to. */
  const pedir = async (acciones: Llamada[]) => {
    propuesta = acciones; hechos.length = 0;
    await mente.turno({ quien: persona.entity, nombre: c.nombres.get(persona.entity)!, texto: "Lía, pon bloques", canal: 0 } as unknown as Parameters<Mente["turno"]>[0]);
    return [...hechos];
  };
  const objetos = () => [...srv.inst.features.allState()].filter(([k]) => k.startsWith("objetos:")).map(([, v]) => v);
  return { c, mente, pedir, objetos, cortar: () => tl.close(), cerrar: async () => { clearInterval(reloj); tp.close(); tl.close(); await srv.close(); } };
}
const bloque = (i: number): Llamada => ({ nombre: "colocar", entrada: { modelo: "bloque", x: -8 + (i % 10), z: 3 + Math.floor(i / 10), nombre: "" } });
const xs = (o: Record<string, unknown>[]) => o.map((v) => Number(v.x)).sort((a, b) => a - b);

for (const porPersona of [0, 40]) {
  test(`30 pieces in a row${porPersona ? ", on behalf of a person" : ""}: every order is confirmed and the world has exactly those`, { timeout: 120_000 }, async (t) => {
    const m = await mundo(porPersona);
    try {
      const todos: Resultado[] = [];
      for (let i = 0; i < 30; i += ACCIONES_MAX) todos.push(...await m.pedir(Array.from({ length: Math.min(ACCIONES_MAX, 30 - i) }, (_, k) => bloque(i + k))));
      const mal = todos.filter((r) => !r.ok).map((r) => r.motivo);
      t.diagnostic(`orders ${todos.length}, confirmed ${todos.length - mal.length}, objects ${m.objetos().length}, refusals ${JSON.stringify([...new Set(mal)])}`);
      assert.equal(todos.length, 30);
      assert.deepEqual(mal, []);
      assert.equal(m.objetos().length, 30);
    } finally { await m.cerrar(); }
  });
}

for (const porPersona of [0, 40]) {
  test(`a reply truly lost${porPersona ? ", on behalf of a person" : ""}: it builds again with no restart, within the deadline, and places nothing twice`, { timeout: 60_000 }, async (t) => {
    const m = await mundo(porPersona);
    try {
      const real = m.c.hacer.bind(m.c);
      m.c.hacer = (f, v, msg) => { if (v !== "colocar") return real(f, v, msg); m.c.hacer = real; return { ok: true } as ReturnType<typeof real>; };
      const inicio = Date.now();
      assert.equal((await m.pedir([bloque(0)]))[0].sinConfirmar, true);
      const [r] = await m.pedir([bloque(1)]);
      const ms = Date.now() - inicio;
      t.diagnostic(`lost reply + next order: ${ms} ms`);
      assert.ok(ms < 10_000, `the deadline is 3 s for the lost reply and at most 3 s for the question to the world: ${ms} ms`);
      assert.ok(r.ok, r.motivo);
      assert.deepEqual(xs(m.objetos()), [-7]);
    } finally { await m.cerrar(); }
  });
}

test("a reply that comes late is never taken as the next order's", { timeout: 60_000 }, async () => {
  const m = await mundo();
  try {
    const real = m.c.hacer.bind(m.c), cola: Parameters<typeof real>[] = [];
    m.c.hacer = (...a) => { cola.push(a); return { ok: true } as ReturnType<typeof real>; }; // the network stalls, in order
    assert.equal((await m.pedir([bloque(0)]))[0].sinConfirmar, true);
    const [parado] = await m.pedir([bloque(1)]); // still stalled: nothing of this one is sent
    assert.equal(parado.ok, false);
    assert.equal(m.objetos().length, 0);
    m.c.hacer = real;
    for (const a of cola.splice(0)) real(...a);
    await hasta(() => m.objetos().length === 1 && !m.mente["obra"]["pendiente"]); // placed, and its receipt is back
    const [r] = await m.pedir([bloque(2)]);
    assert.ok(r.ok, r.motivo);
    assert.deepEqual(xs(m.objetos()), [-8, -6]);
    assert.equal(Number(m.c.s.features.stateOf("objetos").get(r.id!)?.x), -6, "the id of the next order is its own piece");
  } finally { await m.cerrar(); }
});

type Mundo = Awaited<ReturnType<typeof mundo>>;
/** The network stalls: what the body sends waits (the kinds in `pierde` are lost instead) and leaves later in the same order. */
function atascar(m: Mundo, pierde: string[] = []): (() => void) & { preguntado: () => boolean } {
  const real = m.c.hacer.bind(m.c), cola: Parameters<typeof real>[] = [];
  m.c.hacer = (...a) => { if (!pierde.includes(a[1])) cola.push(a); return { ok: true } as ReturnType<typeof real>; };
  const soltar = () => { m.c.hacer = real; for (const a of cola.splice(0)) real(...a); };
  return Object.assign(soltar, { preguntado: () => cola.some((a) => a[1] === "encargo") }); // the question to the world is on its way
}

for (const [caso, i] of [["the same order", 0], ["a different one", 1]] as const) {
  test(`the question reveals that the earlier order WAS done: ${caso} is not sent, it says so, and a later repeat goes`, { timeout: 60_000 }, async () => {
    const m = await mundo();
    try {
      const soltar = atascar(m);
      assert.equal((await m.pedir([bloque(0)]))[0].sinConfirmar, true);
      const reintento = m.pedir([bloque(i)]);
      await hasta(soltar.preguntado);
      soltar();
      const [r] = await reintento;
      assert.equal(r.ok, false);
      assert.match(r.motivo!, /sí se hizo y dejó puesto el objeto «o\d+»[^]*no se ha enviado/);
      await espera(300);
      assert.deepEqual(xs(m.objetos()), [-8]);
      const [otra] = await m.pedir([bloque(i)]);
      assert.ok(otra.ok, otra.motivo);
      assert.deepEqual(xs(m.objetos()), [-8, -8 + i]);
    } finally { await m.cerrar(); }
  });
}

test("the reply to the question is lost and the late receipt comes after: it frees itself, within a deadline", { timeout: 60_000 }, async () => {
  const m = await mundo();
  try {
    const soltar = atascar(m, ["encargo"]);
    assert.equal((await m.pedir([bloque(0)]))[0].sinConfirmar, true);
    assert.equal((await m.pedir([bloque(1)]))[0].ok, false);
    soltar();
    await hasta(() => m.objetos().length === 1 && !m.mente["obra"]["pendiente"]);
    const t = performance.now(), [r] = await m.pedir([bloque(1)]);
    assert.ok(r.ok, r.motivo);
    assert.ok(performance.now() - t < 5000);
    assert.deepEqual(xs(m.objetos()), [-8, -7]);
  } finally { await m.cerrar(); }
});

describe("a slow network: every round trip is longer than the wait for a reply", { concurrency: true }, () => {
  for (const s of [4, 7]) for (const pausa of [0, 1000]) {
    test(`${s} s, asked again after ${pausa} ms: it moves forward, each piece once and each notice about its own piece`, { timeout: 90_000 }, async () => {
      const m = await mundo();
      try {
        const real = m.c.hacer.bind(m.c);
        m.c.hacer = (...a) => { setTimeout(() => real(...a), s * 1000); return { ok: true } as ReturnType<typeof real>; };
        const N = 3, dichas: string[] = [], t = performance.now();
        while (dichas.length < N && performance.now() - t < N * (s + 7) * 1000) {
          const [r] = await m.pedir([bloque(dichas.length)]);
          if (r.ok || r.anterior !== undefined) dichas.push((r.anterior ?? r.id)!);
          await espera(pausa);
        }
        await espera(s * 1000 + 500); // whatever is still on its way lands
        assert.deepEqual(xs(m.objetos()), [-8, -7, -6]);
        assert.deepEqual(dichas.map((id) => Number(m.c.s.features.stateOf("objetos").get(id)?.x)), [-8, -7, -6]);
      } finally { await m.cerrar(); }
    });
  }
});

test("the connection drops during the pause: the orders left are «not done», never «maybe»", { timeout: 60_000 }, async () => {
  const m = await mundo();
  try {
    const turno = m.pedir(Array.from({ length: ACCIONES_MAX }, (_, i) => bloque(i)));
    await hasta(() => m.objetos().length >= 8);
    m.cortar();
    const r = await turno, ultima = r.at(-1)!;
    assert.equal(r.length, ACCIONES_MAX);
    assert.equal(ultima.ok, false);
    assert.equal(ultima.sinConfirmar, undefined, "it never left");
    assert.match(ultima.motivo!, /no estoy conectada/);
  } finally { await m.cerrar(); }
});

for (const [que, quitar, motivo] of [
  ["the connection", (m: Mundo) => m.cortar(), /no estoy conectada/],
  ["the permission", (m: Mundo) => { m.mente.puedeConstruir = false; }, /no me deja construir/],
] as const) {
  test(`${que} goes away during the question: nothing is sent and it says why`, { timeout: 60_000 }, async () => {
    const m = await mundo();
    try {
      const perdida = atascar(m, ["colocar"]);
      assert.equal((await m.pedir([bloque(0)]))[0].sinConfirmar, true);
      perdida();
      const soltar = atascar(m), turno = m.pedir([bloque(1)]);
      await hasta(soltar.preguntado);
      quitar(m);
      await espera(200);
      soltar();
      const [r] = await turno;
      assert.equal(r.ok, false);
      assert.equal(r.sinConfirmar, undefined);
      assert.match(r.motivo!, motivo);
      await espera(300);
      assert.equal(m.objetos().length, 0);
    } finally { await m.cerrar(); }
  });
}

test("the pause does not depend on the wall clock, and a world that cannot be asked is said as it is", { timeout: 60_000 }, async () => {
  const m = await mundo(), reloj = Date.now, obra = (m.mente as unknown as { obra: { esperarPaso(n?: number): Promise<void> | undefined } }).obra;
  try {
    await obra.esperarPaso();
    Date.now = () => reloj() - 60_000;
    const paso = obra.esperarPaso();
    Date.now = reloj;
    // the order of two timers, not the clock: a loaded machine delays both alike
    assert.equal(await Promise.race([Promise.resolve(paso).then(() => true), espera(1000).then(() => false)]), true, "the pause lasted 1 s or more");
    m.c.hacer = (_f, v) => (v === "encargo" ? { ok: false, why: "no such intent" } : { ok: true }) as ReturnType<typeof m.c.hacer>;
    assert.equal((await m.pedir([bloque(0)]))[0].sinConfirmar, true);
    assert.match((await m.pedir([bloque(1)]))[0].motivo!, /este mundo no sabe decir/);
  } finally { Date.now = reloj; await m.cerrar(); }
});
