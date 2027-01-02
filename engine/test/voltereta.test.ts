// voltereta (DSH1): the roll, headless. The server pushes the body (the simulation's own push, no new rule); here: the declaration and both lists,
// the world's switch (off = nothing published and nothing moves; who may flip it; the file written), the roll itself (≈ 3 m along any heading,
// stopped by a wall, refused in the air / seated / recharging / without a heading), the near hearing `rueda` and the page playing the «rodar»
// clip (not with reduced motion), and the cost-0 promise: a world with the piece off runs the same bytes as one without it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import type { MovimientoVista } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { BTN_JUMP, stateHash, setSolids } from "../packages/sim/src/index.ts";
import { crearRoles } from "../packages/server/src/roles-mundo.ts";
import chatServer from "../features/chat/server.ts";
import { crearCliente as crearChat } from "../features/chat/client.ts";
import { voltereta as declaracion, VOLTERETA_M, ENFRIAMIENTO_S } from "../features/voltereta/feature.ts";
import { crearVoltereta, leerVoltereta, MOTIVOS, EMPUJE_M_S, ENFRIAMIENTO_TICKS } from "../features/voltereta/server.ts";
import { crearCliente } from "../features/voltereta/client.ts";
import funciones from "../features/servidor.ts";
import paginas from "../features/cliente.ts";
import { lineaDeAyuda, crearTeclas } from "../apps/plaza/teclas.ts";
import { keeper } from "./util/base.ts";

const sign = signer("una-clave-de-prueba-larga");
const ADMIN = "codigo-de-administracion-largo";

function mundo(o: { activa?: boolean | null; n?: number; archivos?: Map<string, unknown>; reducido?: boolean } = {}) {
  const archivos = o.archivos ?? new Map<string, unknown>(), log: string[] = [];
  const io = { leer: (f: string) => archivos.get(f), escribir: (f: string, d: unknown) => { archivos.set(f, JSON.parse(JSON.stringify(d))); } };
  const roles = crearRoles({ construir: false, admin: ADMIN, firmar: sign, cerrar: (e) => inst.disconnect(e), ahora: () => 0, log: (l) => log.push(l) });
  const partes = [chatServer, roles.part];
  if (o.activa !== null) partes.push(crearVoltereta({ activa: o.activa ?? true }, io));
  const inst: Instance = new Instance({ seed: 3, capacity: 8, k: 50, snapshotEvery: 2, features: partes, log: (l) => log.push(l), identitySign: sign, puede: (who, accion) => roles.puede(who, accion) });
  const gente = Array.from({ length: o.n ?? 2 }, (_, i) => {
    const t = inst.join(i), reloj = { ms: 0 }, c = crearCliente(() => reloj.ms), chat = crearChat(() => 0);
    const rech: string[] = [], vistos: string[] = [], clips: { quien: number; m: MovimientoVista | null }[] = [];
    const s = new ClientSession(t, { features: [c.parts[0], chat.part], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, movimientoReducido: () => !!o.reducido, movimiento: (quien, m) => { clips.push({ quien, m }); return true; } } });
    s.features.tap((f, e, m) => { if (f === "voltereta") { if (e === "rechazado") rech.push(String(m.motivo)); else if (e === "rueda") vistos.push(`${m.quien}:${m.dx},${m.dz}`); } });
    c.voltereta.rumbo = () => [127, 0];
    return { t, s, c, chat: chat.chat, rech, vistos, clips, reloj };
  });
  const pump = (ticks = 1, mando: Record<number, [number, number, number]> = {}) => {
    for (let k = 0; k < ticks; k++) {
      gente.forEach((g, i) => { const [mx, mz, b] = mando[i] ?? [0, 0, 0]; g.s.tick(mx, mz, b); g.t.flush(); g.reloj.ms += 50; });
      inst.tick();
      for (const g of gente) g.t.flush();
    }
  };
  const poner = (i: number, x: number, y: number, z: number) => { const e = gente[i].s.entity; inst.sim.tf.cols.x[e] = fx(x); inst.sim.tf.cols.y[e] = fx(y); inst.sim.tf.cols.z[e] = fx(z); };
  const donde = (i: number) => { const e = gente[i].s.entity; return { x: fxToFloat(inst.sim.tf.cols.x[e]), y: fxToFloat(inst.sim.tf.cols.y[e]), z: fxToFloat(inst.sim.tf.cols.z[e]) }; };
  return { inst, gente, pump, poner, donde, archivos, roles, log };
}

test("voltereta: the declaration meets the plug's rules and is in both lists", () => {
  assert.deepEqual(declaracion.issues, []);
  assert.ok(funciones.some((f) => f.feature.id === "voltereta"));
  assert.ok(paginas.some((f) => f.feature.id === "voltereta"));
  assert.equal(EMPUJE_M_S > 0 && ENFRIAMIENTO_TICKS, Math.round(ENFRIAMIENTO_S * 20));
});

test("voltereta.json: no file = off; a file without `activa` is on; a wrong value is said", () => {
  assert.equal(leerVoltereta(undefined), null);
  assert.deepEqual(leerVoltereta({})!.valor, { activa: true });
  assert.deepEqual(leerVoltereta({ activa: false })!.valor, { activa: false });
  assert.match(leerVoltereta({ activa: "si" })!.problemas.join(), /activa/);
  assert.match(leerVoltereta([])!.problemas.join(), /objeto/);
});

test("voltereta: off = nothing published and a roll is refused with the reason", () => {
  const W = mundo({ activa: false }); const [A] = W.gente;
  W.pump(6); const p0 = W.donde(0);
  assert.equal(A.c.interruptor.activa(), false);
  assert.equal(A.c.voltereta.pedir().ok, false, "the page does not even ask");
  assert.equal(A.s.features.send("voltereta", "voltereta", { dx: 127, dz: 0 }).ok, true, "an agent may ask; the server says no");
  W.pump(3);
  assert.deepEqual(A.rech, [MOTIVOS.apagada]);
  W.pump(40); assert.deepEqual(W.donde(0), p0, "nothing moved");
});

test("voltereta: on, a roll carries the body about 3 m along the heading, then recharges", () => {
  const W = mundo(); const [A, B] = W.gente;
  W.pump(10); W.poner(0, 0, 0, 0); W.poner(1, 5, 0, 5); W.pump(15);
  assert.equal(A.c.interruptor.activa(), true);
  const p0 = W.donde(0);
  assert.deepEqual(A.c.voltereta.pedir([127, 0]), { ok: true });
  W.pump(80);
  const p1 = W.donde(0);
  const m = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  assert.ok(Math.abs(m - VOLTERETA_M) < 0.25, `rolled ${m.toFixed(2)} m, wanted ≈ ${VOLTERETA_M}`);
  assert.ok(Math.abs(p1.z - p0.z) < 0.01 && p1.x > p0.x, "along +x only");
  assert.equal(p1.y, p0.y, "stays on the ground");
  // the near hears it and the page plays the clip, for the roller and for the one watching
  assert.deepEqual(A.vistos, [`${A.s.entity}:127,0`]);
  assert.deepEqual(B.vistos, [`${A.s.entity}:127,0`]);
  assert.deepEqual(A.clips.map((c) => [c.quien, c.m?.clips.join()]), [[A.s.entity, "voltereta"]]);
  assert.equal(B.clips.length, 1);
  // 80 ticks (4 s) later it is ready again; two asks 2 ticks apart: only the first moves, the second is told «recharging»
  A.s.features.send("voltereta", "voltereta", { dx: 0, dz: 127 }); W.pump(2);
  A.s.features.send("voltereta", "voltereta", { dx: 0, dz: 127 }); W.pump(2);
  assert.deepEqual(A.rech, [MOTIVOS.recarga]);
  const antes = W.donde(0); W.pump(80); const despues = W.donde(0);
  assert.ok(despues.z - antes.z < 3.1 && despues.z - antes.z > 1.0, "the second ask added no roll of its own");
});

test("voltereta: every heading rolls the same distance; a wall stops it; a diagonal is not longer", () => {
  for (const [dx, dz] of [[0, -127], [-127, 0], [90, 90], [30, -120]]) {
    const W = mundo({ n: 1 }); W.pump(10); W.poner(0, 0, 0, 0); W.pump(3);
    const p0 = W.donde(0);
    assert.deepEqual(W.gente[0].c.voltereta.pedir([dx, dz]), { ok: true }); W.pump(80);
    const p1 = W.donde(0), m = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    assert.ok(Math.abs(m - VOLTERETA_M) < 0.25, `${dx},${dz}: rolled ${m.toFixed(2)} m`);
  }
  const W = mundo({ n: 1 }); W.pump(10); W.poner(0, 0, 0, 0); W.pump(3); setSolids(W.inst.sim, new Int32Array([fx(1.5), fx(0), fx(-3), fx(2.5), fx(3), fx(3)]));
  assert.deepEqual(W.gente[0].c.voltereta.pedir([127, 0]), { ok: true }); W.pump(80);
  assert.ok(W.donde(0).x < 1.5, `stopped by the wall at x=1.5, got ${W.donde(0).x.toFixed(2)}`);
});

test("voltereta: refused in the air and without a heading; reduced motion plays no clip", () => {
  const W = mundo({ n: 1, reducido: true }); const [A] = W.gente; W.pump(10); W.poner(0, 0, 0, 0); W.pump(3);
  assert.equal(A.c.voltereta.pedir([0, 0]).ok, false, "the page refuses no heading");
  A.s.features.send("voltereta", "voltereta", { dx: 0, dz: 0 }); W.pump(2);
  assert.equal(A.rech.pop(), MOTIVOS.sin);
  W.pump(1, { 0: [0, 0, BTN_JUMP] }); W.pump(2);
  A.s.features.send("voltereta", "voltereta", { dx: 127, dz: 0 }); W.pump(2);
  assert.equal(A.rech.pop(), MOTIVOS.aire);
  W.pump(60);
  assert.deepEqual(A.c.voltereta.pedir([127, 0]), { ok: true }); W.pump(30);
  assert.equal(A.clips.length, 0, "reduce motion: the body goes, no clip");
  assert.equal(A.vistos.length, 1);
});

test("voltereta: only whoever directs or is in charge flips the switch; it is written to voltereta.json", () => {
  const W = mundo({ activa: false });
  const [A, B] = W.gente;
  W.pump(4);
  B.c.interruptor.poner(true); W.pump(3);
  assert.match(B.rech.join(), /Encender o apagar una pieza/, "a visitor cannot");
  assert.equal(B.c.interruptor.activa(), false);
  assert.equal(W.archivos.get("voltereta.json"), undefined);
  assert.deepEqual(A.chat.decir(`/dueño ${ADMIN}`), { ok: true }); W.pump(45);
  assert.deepEqual(A.c.interruptor.poner(true), { ok: true }); W.pump(4);
  assert.equal(B.c.interruptor.activa(), true, "everyone sees it");
  assert.deepEqual(W.archivos.get("voltereta.json"), { schema: "numinia-engine/voltereta@1", activa: true });
  assert.deepEqual(A.c.interruptor.poner(false), { ok: true }); W.pump(4);
  assert.equal(A.c.interruptor.activa(), false);
  assert.deepEqual(W.archivos.get("voltereta.json"), { schema: "numinia-engine/voltereta@1", activa: false });
});

test("voltereta: a world with the piece off runs the same bytes as one without it", () => {
  const a = mundo({ activa: false, n: 1 }), b = mundo({ activa: null, n: 1 });
  for (const W of [a, b]) { W.pump(20, { 0: [1, 0, 0] }); }
  assert.equal(stateHash(a.inst.sim), stateHash(b.inst.sim));
});

test("the dash and the roll have a key on the help line and in the key table", () => {
  const t = crearTeclas(null);
  assert.match(lineaDeAyuda(t), /T: dash/);
  assert.equal(t.etiqueta("voltereta"), "X");
  assert.deepEqual(t.choques(), []);
});

test("voltereta (DSH3): the clip starts when it is asked, once (the echo does not restart it); a refused roll stops it; the page hears the ask", () => {
  const W = mundo({ n: 1 }); const [A] = W.gente; W.pump(10); W.poner(0, 0, 0, 0); W.pump(3);
  const pedidos: string[] = []; A.c.voltereta.alPedir((dx, dz) => pedidos.push(`${dx},${dz}`));
  assert.deepEqual(A.c.voltereta.pedir([127, 0]), { ok: true });
  assert.deepEqual(pedidos, ["127,0"]);
  assert.deepEqual(A.clips.map((c) => [c.quien, c.m?.clips.join()]), [[A.s.entity, "voltereta"]], "before any round trip");
  W.pump(10);
  assert.equal(A.clips.length, 1, "the server's echo (`rueda`) of an own roll does not play it again");
  W.pump(60); // recharged
  W.pump(1, { 0: [0, 0, BTN_JUMP] }); W.pump(2); // in the air: the server will refuse
  assert.deepEqual(A.c.voltereta.pedir([0, 127]), { ok: true });
  assert.equal(A.clips.length, 2);
  W.pump(3);
  assert.equal(A.rech.pop(), MOTIVOS.aire);
  assert.equal(A.clips[2]?.m, null, "refused: the clip played ahead stops");
  assert.equal(A.clips[2]?.quien, A.s.entity);
});
