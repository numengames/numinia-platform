// trepar (TRE1, sim 11): the piece end to end, headless. The simulation climbs (test/trepar-sim.test.ts); here: the declaration, the world's
// switch (off = nothing happens and nothing is published; who may flip it; the file written), the verbs and events through a real server and
// pages (a push climbs and mantles, the agent verb climbs without a stick, jump lets go, the near hears `trepa`, the climber `corona`), the page
// predicting the same top as the server, and the cost-0 promise: a world with the switch off runs the same bytes as one without the piece.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { defineFeature, serverPart } from "../packages/feature/src/index.ts";
import type { ServerApi } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { BTN_JUMP, stateHash } from "../packages/sim/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { trepar as declaracion } from "../features/trepar/feature.ts";
import { crearTrepar, leerTrepar } from "../features/trepar/server.ts";
import { crearCliente } from "../features/trepar/client.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const ADMIN = "codigo-de-administracion-largo";
const FX = { kind: "fixed", min: -100, max: 100, step: 1 / 64 } as const;
// a stand-in for the world's things: solid boxes, some flagged `trepable` (the real flag lives in features/objetos)
const cosas = defineFeature({
  id: "cosas", version: 1, describe: "Cosas sólidas (prueba de trepar).",
  state: { describe: "Cada cosa: su caja y si se trepa.", fields: { solido: { kind: "bool", default: false }, trepable: { kind: "bool", default: false }, bx0: FX, by0: FX, bz0: FX, bx1: FX, by1: FX, bz1: FX } },
});
const BLOQUE = { solido: true, trepable: true, bx0: 5, by0: 0, bz0: -2, bx1: 8, by1: 3, bz1: 2 };
const LISO = { solido: true, trepable: false, bx0: 5, by0: 0, bz0: -2, bx1: 8, by1: 3, bz1: 2 };

function mundo(o: { activa?: boolean | null; cosa?: Record<string, unknown>; n?: number; archivos?: Map<string, unknown> } = {}) {
  const archivos = o.archivos ?? new Map<string, unknown>(), log: string[] = [];
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  let api!: ServerApi;
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), ahora: () => 0, log: (l) => log.push(l) });
  const partes = [serverPart(cosas, (a) => { api = a; }), chatServer, roles.part];
  if (o.activa !== null) partes.push(crearTrepar({ activa: o.activa ?? true }, io));
  const inst: Instance = new Instance({ seed: 3, capacity: 8, k: 50, snapshotEvery: 2, features: partes, log: (l) => log.push(l), identitySign: sign, puede: (who, accion) => roles.puede(who, accion) });
  api.state.set("b1", o.cosa ?? BLOQUE);
  const gente = Array.from({ length: o.n ?? 2 }, (_, i) => {
    const t = inst.join(i), c = crearCliente(), chat = crearChat(() => 0), vistos: string[] = [], rech: string[] = [];
    const s = new ClientSession(t, { features: [c.parts[0], chat.part], identity: keeper(), view: { label() {}, bounce() {}, lleva() {} } });
    s.features.tap((f, e, m) => { if (f === "trepar") { if (e === "rechazado") rech.push(String(m.motivo)); else if (e === "trepa" || e === "corona") vistos.push(`${e}:${m.quien}`); } });
    return { t, s, c, chat: chat.chat, vistos, rech };
  });
  /** One tick of the page's loop for each person: `mando[i]` = [mx, mz, buttons]. */
  const pump = (ticks = 1, mando: Record<number, [number, number, number]> = {}) => {
    for (let k = 0; k < ticks; k++) {
      gente.forEach((g, i) => { const [mx, mz, b] = mando[i] ?? [0, 0, 0]; g.s.tick(mx, mz, b | (g.c.trepar.quiere() ? 64 : 0)); g.t.flush(); });
      inst.tick();
      for (const g of gente) g.t.flush();
    }
  };
  const poner = (i: number, x: number, y: number, z: number) => { const e = gente[i].s.entity; inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.y[e] = fx(y); inst.sim.tf.cols.z[e] = fx(z); };
  const donde = (i: number) => { const e = gente[i].s.entity; return { x: fxToFloat(inst.sim.tf.cols.x[e]), y: fxToFloat(inst.sim.tf.cols.y[e]), z: fxToFloat(inst.sim.tf.cols.z[e]) }; };
  return { inst, gente, pump, poner, donde, archivos, roles, log };
}

test("trepar: the declaration meets the plug's rules and is in both lists", () => {
  assert.deepEqual(declaracion.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "trepar"));
  assert.ok(paginas.some((f) => f.feature.id === "trepar"));
});

test("trepar.json: no file = off; a file without `activa` is on; a wrong value is said", () => {
  assert.equal(leerTrepar(undefined), null);
  assert.deepEqual(leerTrepar({})!.valor, { activa: true });
  assert.deepEqual(leerTrepar({ activa: false })!.valor, { activa: false });
  assert.match(leerTrepar({ activa: "si" })!.problemas.join(), /activa/);
  assert.match(leerTrepar([])!.problemas.join(), /objeto/);
});

test("trepar off: pushing against a flagged block stays a wall, nothing is published, the verb says it is off", () => {
  const W = mundo({ activa: false });
  W.pump(4); W.poner(0, 4.6, 0, 0); W.pump(2);
  assert.equal(W.gente[0].c.interruptor.activa(), false);
  W.pump(120, { 0: [127, 0, 0] });
  assert.equal(W.donde(0).y, 0, "never leaves the ground");
  assert.ok(W.donde(0).x < 5, "stopped at the wall");
  W.gente[0].c.trepar.trepar(true); W.pump(4);
  assert.match(W.gente[0].rech.join(), /apagado/);
  assert.deepEqual(W.gente[0].vistos, []);
});

test("trepar off is the same bytes as a world without the piece (cost 0)", () => {
  const huella = (activa: boolean | null) => {
    const W = mundo({ activa, n: 1 });
    W.pump(4); W.poner(0, 4.6, 0, 0);
    for (let t = 0; t < 100; t++) W.pump(1, { 0: [127, 0, t % 7 === 0 ? BTN_JUMP : 0] });
    return stateHash(W.inst.sim);
  };
  assert.equal(huella(false), huella(null));
});

test("trepar on: a push against the flagged face climbs and mantles onto the top; the climber hears `corona`, the near `trepa`; the page predicted the same top", () => {
  const W = mundo({ activa: true });
  const [A, B] = W.gente;
  W.pump(4); W.poner(0, 4.6, 0, 0); W.poner(1, 4, 0, 6); W.pump(3);
  assert.equal(A.c.interruptor.activa(), true);
  W.pump(40, { 0: [127, 0, 0] }); W.pump(5); // push up the face and over the top, then let the stick go
  const p = W.donde(0);
  assert.ok(Math.abs(p.y - 3) < 0.05, `stands on the top: y ${p.y}`);
  assert.ok(p.x > 5 && p.x < 8, `over the block: x ${p.x}`);
  assert.ok(A.vistos.some((v) => v.startsWith("corona:")), `the climber hears «corona»: ${A.vistos}`);
  assert.ok(B.vistos.some((v) => v === `trepa:${A.s.entity}`), `someone 6 m away hears «trepa»: ${B.vistos}`);
  assert.ok(!B.vistos.some((v) => v.startsWith("corona:")), "«corona» is for the climber only");
  const yo = A.s.predicho();
  assert.ok(Math.abs(yo.y - p.y) < 0.05 && Math.abs(yo.x - p.x) < 0.1, `the page lands where the server does: ${yo.y} vs ${p.y}`);
});

test("trepar on: a block the world did not flag is a wall; the agent's verb climbs without a stick and lets go on `false`; jump lets go", () => {
  const liso = mundo({ cosa: LISO });
  liso.pump(4); liso.poner(0, 4.6, 0, 0);
  liso.pump(80, { 0: [127, 0, 0] });
  assert.equal(liso.donde(0).y, 0, "not flagged: not climbed");
  assert.ok(liso.donde(0).x < 5, "a wall");

  const W = mundo();
  const [A] = W.gente;
  W.pump(4); W.poner(0, 4.8, 0, 0); W.pump(2);
  assert.deepEqual(A.c.trepar.trepar(true), { ok: true });
  W.pump(15);
  const medio = W.donde(0).y;
  assert.ok(medio > 0.5 && medio < 3, `climbing with no stick: y ${medio}`);
  assert.deepEqual(A.c.trepar.trepar(false), { ok: true });
  W.pump(40);
  assert.equal(W.donde(0).y, 0, "let go: falls back to the ground");

  A.c.trepar.trepar(true); W.pump(12);
  assert.ok(W.donde(0).y > 0.3);
  A.c.trepar.trepar(false); W.pump(3);
  W.pump(1, { 0: [0, 0, BTN_JUMP] }); W.pump(40);
  assert.ok(W.donde(0).y < 3 - 0.01 || W.donde(0).x > 8, "a jump moves you away from the face instead of going on up");
});

test("trepar: only whoever directs or is in charge flips the switch; it is written to trepar.json; a turn-off lets people go", () => {
  const W = mundo({ activa: false });
  const [A, B] = W.gente;
  W.pump(4);
  B.c.interruptor.poner(true); W.pump(3);
  assert.match(B.rech.join(), /Encender o apagar una pieza/, "a visitor cannot");
  assert.equal(B.c.interruptor.activa(), false);
  assert.equal(W.archivos.get("trepar.json"), undefined);
  assert.deepEqual(A.chat.decir(`/dueño ${ADMIN}`), { ok: true }); W.pump(45);
  assert.deepEqual(A.c.interruptor.poner(true), { ok: true }); W.pump(4);
  assert.equal(A.c.interruptor.activa(), true);
  assert.equal(B.c.interruptor.activa(), true, "everyone sees it");
  assert.deepEqual(W.archivos.get("trepar.json"), { schema: "numinia-engine/trepar@1", activa: true });
  W.poner(0, 4.8, 0, 0); W.pump(2);
  assert.deepEqual(A.c.trepar.trepar(true), { ok: true }); W.pump(15);
  assert.ok(W.donde(0).y > 0.5, "climbing");
  assert.deepEqual(A.c.interruptor.poner(false), { ok: true }); W.pump(60);
  assert.equal(A.c.interruptor.activa(), false);
  assert.equal(W.donde(0).y, 0, "turned off in the middle of a climb: the climber is let go and falls");
  assert.deepEqual(W.archivos.get("trepar.json"), { schema: "numinia-engine/trepar@1", activa: false });
});
