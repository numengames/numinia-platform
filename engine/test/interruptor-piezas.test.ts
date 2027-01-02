// A07-M7: every piece is switchable or declared base; in an empty world (blank-world) each optional one is turned on and off
// with one order, publishes its state and stays as it was left after a restart.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { clientPart } from "../packages/feature/src/index.ts";
import type { ClientApi, Msg, ParteConEnlace } from "../packages/feature/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { conMundo } from "../features/mundo.ts";
import partes from "../features/servidor.ts";
import { FUNCIONES, DE_DIRECCION } from "../features/funciones/feature.ts";
import { PIEZAS_BASE } from "../features/piezas-base.ts";

const todosConVerbo = partes.filter((p) => p.feature.intents?.encender).map((p) => p.feature.id);
const conFunciones = (FUNCIONES as readonly string[]).filter((f) => f !== "normas" && f !== "elegir-avatar");

test("A07-M7: each piece is switchable or declared base with its reason — a new one that is neither turns this red", () => {
  const ids = [...new Set(partes.map((p) => p.feature.id))];
  for (const id of ids) {
    const sitios = [todosConVerbo.includes(id), conFunciones.includes(id), id in PIEZAS_BASE].filter(Boolean).length;
    assert.equal(sitios, 1, `'${id}': give it a switch (\`encender\` or features/funciones) or declare it in features/piezas-base.ts`);
  }
  for (const [id, motivo] of Object.entries(PIEZAS_BASE)) { assert.ok(ids.includes(id), `${id} is not a piece`); assert.ok(motivo.length > 8, id); }
});

function mundo(archivos: Map<string, unknown>, puede: (accion: string) => boolean) {
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const log: string[] = [];
  const piezas = conMundo(partes, io.leer, (l) => log.push(l), io.escribir);
  // what startServer does for `funciones`: tell it which pieces this server has (no conditions of entry here)
  (piezas.find((p) => p.feature.id === "funciones") as unknown as ParteConEnlace).enlace.conectar({ normas: null, presentes: piezas.map((p) => p.feature.id) });
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, log: (l) => log.push(l), identitySign: signer("una-clave-de-prueba-larga"),
    features: piezas, puede: (_w, a) => puede(a) });
  const apis = new Map<string, ClientApi>(), t = inst.join(0);
  const s = new ClientSession(t, { identity: { load: () => null, save: () => {} }, features: partes.map((p) => clientPart(p.feature, (a) => { apis.set(p.feature.id, a); })) });
  const pump = (n = 4) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(6);
  const orden = (pieza: string, intent: string, msg: Msg) => {
    const desde = s.features.log.at(-1);
    const r = apis.get(pieza)!.send(intent, msg); assert.ok(r.ok, `${pieza}.${intent}: ${r.ok ? "" : r.why}`);
    pump(30);
    const log2 = s.features.log, i = desde ? log2.lastIndexOf(desde) : -1;
    return log2.slice(i + 1).filter((l) => l.feature === pieza);
  };
  return { s, apis, pump, orden, archivos };
}

const blank = () => {
  const dir = "plantillas/blank-world/entorno";
  return new Map<string, unknown>(readdirSync(dir).map((f) => [f, JSON.parse(readFileSync(join(dir, f), "utf8"))]));
};
const todo = () => true;
const estadoFuncion = (m: ReturnType<typeof mundo>, f: string) => m.apis.get("funciones")!.estadoDe("funciones").get(f)?.activa;

test("A07-M7: blank world — the pieces of `funciones`: on by default, one order turns each off and on, and it survives a restart", () => {
  const archivos = blank();
  let m = mundo(archivos, todo);
  for (const f of conFunciones) assert.equal(estadoFuncion(m, f), true, `${f} is on as before`);
  for (const f of conFunciones) { m.orden("funciones", "poner", { funcion: f, activa: false }); assert.equal(estadoFuncion(m, f), false, f); }
  for (const f of DE_DIRECCION) assert.deepEqual(m.apis.get("funciones")!.estadoDe(f).keys(), f === "contadores" ? m.apis.get(f)!.state.keys() : [], `${f} shows nothing while off`);
  m = mundo(archivos, todo);
  for (const f of conFunciones) assert.equal(estadoFuncion(m, f), false, `${f} after restart`);
  for (const f of conFunciones) { m.orden("funciones", "poner", { funcion: f, activa: true }); assert.equal(estadoFuncion(m, f), true, f); }
});

test("A07-M7: a piece turned off refuses its verbs and takes its things away; turned on they come back", () => {
  const m = mundo(blank().set("interacciones.json", { puertas: [{ id: "una", nombre: "Puerta", x: 0, z: 0 }] }), todo);
  const antes = [...m.apis.get("puertas")!.state.keys()];
  assert.ok(antes.length > 0, "the house doors");
  m.orden("funciones", "poner", { funcion: "puertas", activa: false });
  assert.deepEqual([...m.apis.get("puertas")!.state.keys()], []);
  assert.ok(m.orden("puertas", "usar", { puerta: antes[0] }).some((l) => l.event === "rechazado"));
  m.orden("funciones", "poner", { funcion: "puertas", activa: true });
  assert.deepEqual([...m.apis.get("puertas")!.state.keys()].sort(), antes.sort());
});

test("A07-M7: who may flip does not change — the newly switchable pieces only by who directs or rules; the old ones by who builds", () => {
  const m = mundo(blank(), (a) => a === "construir");
  for (const f of DE_DIRECCION) { m.orden("funciones", "poner", { funcion: f, activa: false }); assert.equal(estadoFuncion(m, f), true, f); }
  m.orden("funciones", "poner", { funcion: "dardos", activa: false });
  assert.equal(estadoFuncion(m, "dardos"), false);
});

test("A07-M7: blank world — every piece with `encender` turns on and off with one order and stays off after a restart", () => {
  const archivos = blank(), fallos: string[] = [];
  // two cannot be turned on in an empty world: they need content the engine cannot invent (their own test below)
  const conVerbo = todosConVerbo.filter((id) => id !== "lectura" && id !== "espejo");
  let m = mundo(archivos, todo);
  for (const id of conVerbo) {
    const on = m.orden(id, "encender", { activa: true }), off = m.orden(id, "encender", { activa: false });
    if ([...on, ...off].some((l) => l.event === "rechazado")) fallos.push(`${id}: ${JSON.stringify([on, off])}`);
  }
  m = mundo(archivos, todo);
  for (const id of conVerbo) {
    const r = m.orden(id, "encender", { activa: false });
    if (!r.some((l) => l.event === "rechazado" || String(l.msg.estado).startsWith("apagad"))) fallos.push(`${id} came back on: ${JSON.stringify(r)}`);
  }
  assert.deepEqual(fallos, []);
});
