import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { aplicar, type Plegado } from "../packages/server/src/datos.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { loopbackPair } from "../packages/net/src/index.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Obra, type Modelo3D } from "../packages/agent/src/obra.ts";
import chat from "../features/chat/server.ts";
import gestos from "../features/gestos/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { crearCliente as clienteObjetos } from "../features/objetos/client.ts";
import { OPS_VISTAS } from "../features/objetos/feature.ts";

const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as Modelo3D[];
const bloque = { modelo: biblioteca[0].modelo, nombre: "prueba", x: 2, y: 0, z: 1, ry: 0, decorado: false };

// A world with one person who may build; `p.colocar(m)` sends the raw intent exactly as the transport would deliver it.
function mundo() {
  const ahora = () => Date.parse("2000-01-01T00:00:00Z");
  const roles = crearRoles({ construir: true, ahora, log: () => {} });
  const datos: Plegado = { version: 0, state: new Map(), store: new Map() };
  let semilla = 0;
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: () => "e".repeat(24), now: ahora, random: () => (++semilla * 23 % 61) / 61,
    features: [chat, gestos, crearObjetos(), roles.part], puede: roles.puede, log: () => {},
    storage: { load: () => null, record: (f, _v, op) => { if (f === "objetos") aplicar(datos, op); } },
  });
  const ob = clienteObjetos(), t = inst.join(10);
  const enviados: Record<string, unknown>[] = [];
  const s = new ClientSession(t, { identity: { load: () => null, save: () => {} }, features: [ob.part], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const recibos: { id: string; accion: string }[] = [];
  s.features.tap((f, e, m) => { if (f === "objetos" && e === "hecho") recibos.push({ id: String(m.id), accion: String(m.accion) }); });
  const envio = s.features.send.bind(s.features);
  s.features.send = ((f: string, v: string, m: Record<string, unknown>) => { if (f === "objetos" && v === "colocar") enviados.push({ ...m }); return envio(f, v, m); }) as typeof s.features.send;
  const paso = () => { t.flush(); s.tick(0, 0); };
  const avanzar = async (n: number) => { for (let i = 0; i < n; i++) { paso(); inst.tick(); await pausa(); } };
  const colocar = (m: Record<string, unknown>) => { const r = s.features.send("objetos", "colocar", m); assert.ok(r.ok, JSON.stringify(r)); };
  return { inst, s, datos, avanzar, colocar, recibos, enviados, constructor: ob.constructor };
}

test("a colocar resent by the transport with the same number and content places one object", async () => {
  const w = mundo();
  await w.avanzar(5);
  w.colocar({ ...bloque, op: 5 }); w.colocar({ ...bloque, op: 5 }); // the same tick
  await w.avanzar(3);
  w.colocar({ ...bloque, op: 5 }); // a few ticks later
  await w.avanzar(5);
  assert.equal(w.datos.state.size, 1);
  assert.equal(w.recibos.filter((r) => r.accion === "colocar").length, 3); // each copy is answered; all name the one object
  assert.equal(new Set(w.recibos.map((r) => r.id)).size, 1);
});

test("the same number with other content is a new operation", async () => {
  const w = mundo();
  await w.avanzar(5);
  w.colocar({ ...bloque, op: 7 }); w.colocar({ ...bloque, x: 4, op: 7 });
  await w.avanzar(5);
  assert.equal(w.datos.state.size, 2);
});

test("without a number (an older page) two identical colocar still place two objects, as before", async () => {
  const w = mundo();
  await w.avanzar(5);
  w.colocar({ ...bloque }); w.colocar({ ...bloque });
  await w.avanzar(5);
  assert.equal(w.datos.state.size, 2);
});

test("the world remembers only OPS_VISTAS numbers per person: an older number is a new operation again", async () => {
  const w = mundo();
  await w.avanzar(5);
  for (let op = 1; op <= OPS_VISTAS + 1; op++) { w.colocar({ ...bloque, x: op, op }); await w.avanzar(8); }
  await w.avanzar(3);
  const antes = w.datos.state.size;
  assert.equal(antes, OPS_VISTAS + 1);
  w.colocar({ ...bloque, x: 1, op: 1 }); // forgotten: placed again
  w.colocar({ ...bloque, x: OPS_VISTAS + 1, op: OPS_VISTAS + 1 }); // still remembered: not placed
  await w.avanzar(5);
  assert.equal(w.datos.state.size, antes + 1);
});

test("the page numbers each colocar differently, and a resend of one of them places nothing", async () => {
  const w = mundo();
  await w.avanzar(5);
  assert.ok(w.constructor.colocar(w.constructor.biblioteca[0].id).ok);
  assert.ok(w.constructor.colocar(w.constructor.biblioteca[0].id).ok);
  await w.avanzar(5);
  assert.equal(w.enviados.length, 2);
  const ops = w.enviados.map((m) => Number(m.op));
  assert.ok(ops.every((o) => o > 0) && ops[0] !== ops[1], JSON.stringify(ops));
  assert.equal(w.datos.state.size, 2);
  w.colocar(w.enviados[0]); // the transport repeats the first one
  await w.avanzar(5);
  assert.equal(w.datos.state.size, 2);
});

// A body whose reply never comes: the stub records what the body sends and refuses it, so nothing waits.
function cuerpoMudo(inicial?: number) {
  const [, cliente] = loopbackPair(), c = new Cuerpo(cliente, ""), enviados: Record<string, unknown>[] = [];
  c.hacer = ((_f: string, v: string, m: Record<string, unknown>) => { enviados.push({ v, ...m }); return { ok: false as const, why: "mudo" }; }) as typeof c.hacer;
  return { obra: new Obra(c, biblioteca, inicial), enviados };
}

test("the AI's body numbers its colocar, and each one differently", async () => {
  const { obra, enviados } = cuerpoMudo();
  await obra.hacer("colocar", { modelo: biblioteca[0].id, x: 2, z: 1 });
  await obra.hacer("colocar", { modelo: biblioteca[0].id, x: 2, z: 1 });
  const ops = enviados.filter((m) => m.v === "colocar").map((m) => Number(m.op));
  assert.equal(ops.length, 2);
  assert.ok(ops.every((o) => o > 0 && o <= 65535) && ops[0] !== ops[1], JSON.stringify(ops));
});

test("more than 16 bodies in one process never draw the same operation number", async () => {
  const cuerpos = Array.from({ length: 40 }, () => cuerpoMudo());
  for (let vuelta = 0; vuelta < 3; vuelta++) for (const k of cuerpos) await k.obra.hacer("colocar", { modelo: biblioteca[0].id, x: 2, z: 1 });
  const todas = cuerpos.flatMap((k) => k.enviados.map((m) => Number(m.op)));
  assert.equal(todas.length, 120);
  assert.equal(new Set(todas).size, 120, "a number was used twice");
});

test("a body with an explicit first number keeps its own sequence", async () => {
  const { obra, enviados } = cuerpoMudo(100);
  await obra.hacer("colocar", { modelo: biblioteca[0].id, x: 2, z: 1 });
  assert.equal(enviados[0].op, 101);
});
