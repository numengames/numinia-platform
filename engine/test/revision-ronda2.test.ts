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
import { Obra, type Modelo3D } from "../packages/agent/src/obra.ts";
import chat from "../features/chat/server.ts";
import gestos from "../features/gestos/server.ts";
import { crearObjetos } from "../features/objetos/server.ts";
import { ENCARGO_TICKS } from "../features/objetos/feature.ts";

const ficha = JSON.parse(readFileSync("aventuras/ejemplo/habitantes/lia.json", "utf8")) as Habitante;
const h: Habitante = { ...ficha, saludo: { ...ficha.saludo, radio: 0 }, cerebro: { ...ficha.cerebro!, obraPorPersona: 5, topeDiario: 10 } };
const biblioteca = JSON.parse(readFileSync("features/objetos/biblioteca.json", "utf8")).modelos as Modelo3D[];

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

// Revisión ronda 2: pruebas rojas del revisor.
test("revisión: a resent operation number answered after the request expired says it is NOT open", async () => {
  const { c, a, avanzar } = await mundo();
  const recibos: Record<string, unknown>[] = [];
  c.s.features.tap((f, e, m) => { if (f === "objetos" && e === "hecho" && m.accion === "encargo") recibos.push({ ...m }); });
  await avanzar(5);
  const abrir = { por: a.s.entity, tope: 5, op: 77 };
  assert.ok(c.hacer("objetos", "encargo", abrir).ok);
  await avanzar(3);
  await avanzar(ENCARGO_TICKS + 20, false); // the request lapses (building now says «caducado»)
  assert.ok(c.hacer("objetos", "encargo", abrir).ok); // the resend
  await avanzar(3);
  assert.deepEqual(recibos.map((m) => [m.op, m.abierto]), [[77, true], [77, false]]);
});

test("revisión: a substitute body on the same entity whose first number collides never inherits the previous one's request", async () => {
  const { c, a, b, avanzar } = await mundo();
  const una = new Obra(c, biblioteca, 10), otra = new Obra(c, biblioteca, 10); // same first number: both send op 11
  await avanzar(5);
  const primera = una.encargo(a.s.entity, 5);
  await avanzar(3);
  assert.equal((await primera).ok, true);
  const segunda = otra.encargo(b.s.entity, 5);
  await avanzar(3);
  assert.equal((await segunda).ok, false); // the world holds the request of `a`: it is not the substitute's success
});
