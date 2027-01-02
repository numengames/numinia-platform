import "./en-castellano.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { Instance } from "../packages/instance/src/index.ts";
import { emitirAgente, today } from "../packages/instance/src/identidad.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { aplicar, type Plegado } from "../packages/server/src/datos.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { Cuerpo } from "../packages/agent/src/index.ts";
import { Guion } from "../packages/agent/src/guion.ts";
import type { Habitante } from "../packages/agent/src/formato.ts";
import { Obra, RESPUESTA_MS, type Modelo3D } from "../packages/agent/src/obra.ts";
import chat from "../features/chat/server.ts";
import gestos from "../features/gestos/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";

const ficha = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const h: Habitante = { ...ficha, saludo: { ...ficha.saludo, radio: 0 }, cerebro: { ...ficha.cerebro!, obraPorPersona: 5, topeDiario: 10 } };
const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as Modelo3D[];
const bloque = { modelo: "bloque", nombre: "prueba", x: 2, z: 1 };

// Let the world process an intent while the body holds back its reader, never reordering packets.
async function mundo() {
  const ahora = () => Date.parse("2000-01-01T00:00:00Z"), firma = () => "f".repeat(24);
  const roles = crearRoles({ construir: true, habitante: (id) => id === h.id ? h : undefined, ahora, log: () => {} });
  const datos: Plegado = { version: 0, state: new Map(), store: new Map() };
  let semilla = 0;
  const inst = new Instance({
    seed: 3, capacity: 16, k: 8, snapshotEvery: 2, aparicion: { x: 0, z: 0, radio: 1 },
    identitySign: () => "e".repeat(24), now: ahora, random: () => (++semilla * 23 % 61) / 61,
    agentes: { sign: firma, nombre: (id) => id === h.id ? h.nombre : null },
    features: [chat, gestos, crearObjetos(), roles.part], puede: roles.puede, log: () => {},
    storage: { load: () => null, record: (f, _v, op) => { if (f === "objetos") aplicar(datos, op); } },
  });
  const cli = inst.join(0), c = new Cuerpo(cli, emitirAgente(firma, h.id, today(ahora()))), g = new Guion(c, h);
  g.modo = "quieta";
  const envios: (string | number)[] = [], recibos: string[] = [], hacer = c.hacer.bind(c);
  c.hacer = (f, v, m) => {
    if (f === "objetos") envios.push(v === "encargo" ? Number(m.por) : v);
    return hacer(f, v, m);
  };
  c.s.features.tap((f, e, m) => {
    if (f === "objetos" && (e === "hecho" || e === "rechazado")) recibos.push(String(m.accion ?? e));
  });
  const conectar = (owner: number) => {
    const t = inst.join(owner), s = new ClientSession(t, { identity: { load: () => null, save: () => {} } });
    const pedir = () => assert.ok(s.features.send("chat", "decir", { texto: `${h.nombre}, pon un bloque.` }).ok);
    const cupo = () => (datos.store.get(`e:${s.who!.id}`) as { n: number } | undefined)?.n ?? 0;
    return { s, pedir, cupo, paso: () => { t.flush(); s.tick(0, 0); } };
  };
  const a = conectar(10), b = conectar(20);
  const avanzar = async (n: number, leer = true) => {
    for (let i = 0; i < n; i++) { if (leer) g.paso(); a.paso(); b.paso(); inst.tick(); await pausa(); }
  };
  return { inst, cli, c, g, a, b, envios, recibos, datos, avanzar };
}


// Drop what the world has already answered to the body: a receipt lost in transit.
type Bandeja = { inbox: Uint8Array[] }; // the loopback transport keeps what is on its way here
const bandeja = (cli: unknown) => (cli as Bandeja).inbox;
const perder = (cli: unknown) => { bandeja(cli).length = 0; };

test("a lost close receipt leaves no doubt: the next request asks the world, then builds (no timer releases it)", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { cli, c, a, b, envios, datos, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  const abierta = obra.encargo(a.s.entity, 5);
  await avanzar(2); assert.ok((await abierta).ok);
  const cierre = obra.cerrarEncargo();
  await avanzar(1, false); perder(cli);
  t.mock.timers.tick(RESPUESTA_MS + 1);
  assert.equal((await cierre).ok, false);
  assert.equal((await obra.hacer("colocar", bloque)).ok, false); // still unknown: no work
  t.mock.timers.tick(10 * RESPUESTA_MS); // time alone frees nothing
  assert.equal((await obra.hacer("colocar", bloque)).ok, false);
  const nueva = obra.encargo(b.s.entity, 5);
  await avanzar(4);
  const r = await nueva;
  t.diagnostic(JSON.stringify({ envios, abierta: r.ok }));
  assert.ok(r.ok);
  const colocado = obra.hacer("colocar", { ...bloque, x: 3 });
  await avanzar(3); assert.ok((await colocado).ok);
  assert.deepEqual([a.cupo(), b.cupo(), datos.state.size], [0, 1, 1]);
  const fin = obra.cerrarEncargo();
  await avanzar(2); assert.ok((await fin).ok);
});

test("a resent or late operation number does nothing: it never reopens, renews or counts again", async () => {
  const { c, cli, a, avanzar } = await mundo();
  const recibos: Record<string, unknown>[] = [];
  c.s.features.tap((f, e, m) => { if (f === "objetos" && (e === "hecho" || e === "rechazado") && m.accion === "encargo") recibos.push({ ...m }); });
  await avanzar(5);
  const abrir = { por: a.s.entity, tope: 5, op: 77 };
  assert.ok(c.hacer("objetos", "encargo", abrir).ok);
  assert.ok(c.hacer("objetos", "encargo", abrir).ok); // the same number twice
  await avanzar(3);
  assert.deepEqual(recibos.map((m) => [m.op, m.abierto]), [[77, true], [77, true]]);
  assert.ok(c.hacer("objetos", "encargo", { por: -1, tope: 0, op: 78 }).ok);
  await avanzar(2);
  assert.ok(c.hacer("objetos", "encargo", abrir).ok); // the opening arrives again after the close
  await avanzar(2);
  assert.deepEqual(recibos.map((m) => [m.op, m.abierto]), [[77, true], [77, true], [78, false], [77, false]]);
  assert.ok(c.hacer("objetos", "colocar", { modelo: biblioteca.find((m) => m.id === "bloque")!.modelo, nombre: "x", x: 2, y: 0, z: 1, ry: 0, decorado: false, tipo: "modelo", ext: "glb" }).ok);
  await avanzar(3); cli.flush();
  assert.equal(a.cupo(), 0); // closed: what the AI places now is its own, never charged to the person
});

test("a receipt of another requester's operation is never taken as one's own", async () => {
  const { c, a, b, datos, avanzar } = await mundo();
  const una = new Obra(c, biblioteca, 10), otra = new Obra(c, biblioteca, 500); // a substitute with the same alias and entity
  await avanzar(5);
  const primera = una.encargo(a.s.entity, 5), segunda = otra.encargo(b.s.entity, 5);
  await avanzar(4);
  const [r1, r2] = [await primera, await segunda];
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, false); // the world refused the second: it is not the first's success
  assert.deepEqual([a.cupo(), b.cupo(), datos.state.size], [0, 0, 0]);
});

test("receipts out of order: the latest operation decides, an older one never reopens", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { cli, c, a, b, datos, avanzar } = await mundo();
  const obra = new Obra(c, biblioteca);
  await avanzar(5);
  const intento = obra.encargo(a.s.entity, 5);
  await avanzar(1, false);
  t.mock.timers.tick(RESPUESTA_MS + 1); // deadline: the Obra closes by itself
  assert.equal((await intento).ok, false);
  await avanzar(1, false);
  const entrada = bandeja(cli), llegados = entrada.splice(0); // the replies of the opening and of the close
  const recibos = llegados.filter((x) => x.length < 80);
  for (const x of [...llegados.filter((x) => !recibos.includes(x)), ...recibos.reverse()]) entrada.push(x);
  cli.flush(); await pausa();
  const nueva = obra.encargo(b.s.entity, 5);
  await avanzar(3); assert.ok((await nueva).ok);
  const colocado = obra.hacer("colocar", bloque);
  await avanzar(3); assert.ok((await colocado).ok);
  assert.deepEqual([a.cupo(), b.cupo(), datos.state.size], [0, 1, 1]);
  const fin = obra.cerrarEncargo();
  await avanzar(2); assert.ok((await fin).ok);
});
