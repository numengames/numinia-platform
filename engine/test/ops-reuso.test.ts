import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setImmediate as pausa } from "node:timers/promises";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { aplicar, type Plegado } from "../packages/server/src/datos.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import { type Modelo3D } from "../packages/agent/src/obra.ts";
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
  const t2 = inst.join(11), ob2 = clienteObjetos();
  const s2 = new ClientSession(t2, { identity: { load: () => null, save: () => {} }, features: [ob2.part], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const enviados: Record<string, unknown>[] = [];
  const s = new ClientSession(t, { identity: { load: () => null, save: () => {} }, features: [ob.part], view: { label() {}, bounce() {}, place() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
  const recibos: { id: string; accion: string }[] = [];
  s.features.tap((f, e, m) => { if (f === "objetos" && e === "hecho") recibos.push({ id: String(m.id), accion: String(m.accion) }); });
  const envio = s.features.send.bind(s.features);
  s.features.send = ((f: string, v: string, m: Record<string, unknown>) => { if (f === "objetos" && v === "colocar") enviados.push({ ...m }); return envio(f, v, m); }) as typeof s.features.send;
  const paso = () => { t.flush(); s.tick(0, 0); t2.flush(); s2.tick(0, 0); };
  const avanzar = async (n: number) => { for (let i = 0; i < n; i++) { paso(); inst.tick(); await pausa(); } };
  const colocar = (m: Record<string, unknown>) => { const r = s.features.send("objetos", "colocar", m); assert.ok(r.ok, JSON.stringify(r)); };
  const colocar2 = (m: Record<string, unknown>) => { const r = s2.features.send("objetos", "colocar", m); assert.ok(r.ok, JSON.stringify(r)); };
  return { colocar2, inst, s, datos, avanzar, colocar, recibos, enviados, constructor: ob.constructor };
}



// H3 (round 4): a number reused with other content must not make a late resend of the FIRST copy place again.
test("a late resend of the first copy, after its number was reused with other content, places nothing", async () => {
  const w = mundo();
  await w.avanzar(5);
  w.colocar({ ...bloque, op: 9 }); await w.avanzar(4);
  w.colocar({ ...bloque, x: 5, op: 9 }); await w.avanzar(4);   // same number, other content: a new operation
  assert.equal(w.datos.state.size, 2);
  const antes = w.recibos.length;
  w.colocar({ ...bloque, op: 9 }); await w.avanzar(4);          // late resend of the first copy
  w.colocar({ ...bloque, x: 5, op: 9 }); await w.avanzar(4);    // and of the second
  assert.equal(w.datos.state.size, 2, "a resend placed again");
  assert.equal(w.recibos.length, antes + 2, "each resend is still answered with its receipt");
  assert.equal(new Set(w.recibos.map((r) => r.id)).size, 2);
});

test("op 0 is unchanged: identical colocar without a number still place each time", async () => {
  const w = mundo();
  await w.avanzar(5);
  w.colocar({ ...bloque }); w.colocar({ ...bloque, op: 0 }); await w.avanzar(5);
  assert.equal(w.datos.state.size, 2);
});

test("the same number from another person is not a repeat, also after the number was reused", async () => {
  const w = mundo();
  await w.avanzar(5);
  w.colocar({ ...bloque, op: 5 }); w.colocar({ ...bloque, x: 4, op: 5 }); await w.avanzar(5);
  w.colocar2({ ...bloque, op: 5 }); await w.avanzar(5);
  assert.equal(w.datos.state.size, 3);
});

test("the memory stays bounded: entries per person never pass OPS_VISTAS, so the oldest copy is forgotten", async () => {
  const w = mundo();
  await w.avanzar(5);
  // OPS_VISTAS + 1 placements all under the SAME number with different content: only the last OPS_VISTAS are remembered.
  for (let i = 0; i <= OPS_VISTAS; i++) { w.colocar({ ...bloque, x: i, op: 3 }); await w.avanzar(6); }
  await w.avanzar(3);
  const antes = w.datos.state.size;
  assert.equal(antes, OPS_VISTAS + 1);
  w.colocar({ ...bloque, x: 0, op: 3 });                // evicted: placed again (the documented window)
  w.colocar({ ...bloque, x: OPS_VISTAS, op: 3 });       // remembered: not placed
  await w.avanzar(5);
  assert.equal(w.datos.state.size, antes + 1);
});

test("the quota still holds: distinct and reused numbers cannot get past it", async () => {
  const a = mundo(), b = mundo();
  await a.avanzar(5); await b.avanzar(5);
  for (let i = 1; i <= 300; i++) {
    const m = { ...bloque, x: i % 50, z: Math.floor(i / 50) };
    a.colocar({ ...m, op: (i % 5) + 1 }); b.colocar({ ...m });
    if (i % 10 === 0) { await a.avanzar(2); await b.avanzar(2); }
  }
  await a.avanzar(10); await b.avanzar(10);
  assert.equal(a.datos.state.size, b.datos.state.size);
});
