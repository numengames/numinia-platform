// impulso + sonido (IMP2): a dash SOUNDS. The server (not each page, D-048) sends one `suena` per dash, at the middle of the way, to everybody within
// range, the dasher included, with one seed; and the page is told the way it went (`alTramo`) so the drawn body can glide over it, others a moment later.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { BTN_IMPULSO } from "../packages/sim/src/index.ts";
import { crearImpulso } from "../features/impulso/server.ts";
import { crearImpulsoCliente } from "../features/impulso/client.ts";
import { IMPULSO_M, RETRASO_AJENO_MS } from "../features/impulso/feature.ts";
import { crearSonido } from "../features/sonido/server.ts";
import { crearCliente as clienteSonido } from "../features/sonido/client.ts";
import { COMPARTIDOS } from "../apps/plaza/sonidos.ts";
import { keeper } from "./util/base.ts";

type Tramo = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };

function mundo(cerca = true) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearImpulso(), crearSonido({})], log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const gente = [0, 1].map((i) => {
    const t = inst.join(i), c = crearImpulsoCliente(), so = clienteSonido();
    const tramos: { quien: number; t: Tramo; retraso: number; quieto: boolean }[] = [];
    const s = new ClientSession(t, { features: [c.part, so.part], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, here: () => ({ x: 0, y: 0, z: 0 }) } });
    c.impulso.alTramo((quien, tr, retraso, quieto) => tramos.push({ quien, t: tr, retraso, quieto }));
    c.impulso.restante = () => s.predicho().imp;
    return { t, s, c: c.impulso, tramos, oido: so.estado };
  });
  const tickPagina = (g: (typeof gente)[number]) => {
    const r = g.c.tomar(), antes = r ? g.s.predicho() : null;
    g.s.tick(r ? r[0] : 0, r ? r[1] : 0, r ? BTN_IMPULSO : 0);
    if (antes) g.c.tras(antes, g.s.predicho());
    g.t.flush();
  };
  const pump = (n = 1) => { for (let k = 0; k < n; k++) { for (const g of gente) tickPagina(g); inst.tick(); for (const g of gente) g.t.flush(); } };
  pump(2);
  gente.forEach((g, i) => { inst.sim.tf.cols.x[g.s.entity] = fx(cerca ? i * 3 : i * 200); inst.sim.tf.cols.z[g.s.entity] = fx(0); inst.sim.tf.cols.y[g.s.entity] = 0; });
  pump(15);
  return { inst, gente, pump };
}
const suenan = (s: ClientSession) => s.features.log.filter((l) => l.feature === "sonido" && l.event === "suena");

test("impulso: the server sends ONE sound per dash, with a seed, at the middle of the way, to the dasher and to those near", () => {
  const w = mundo(); const [a, b] = w.gente;
  assert.deepEqual(a.c.pedir([0, 127]), { ok: true });
  w.pump(4);
  for (const g of w.gente) assert.equal(suenan(g.s).length, 1, "each page gets exactly one");
  const ea = suenan(a.s)[0].msg, eb = suenan(b.s)[0].msg;
  assert.equal(ea.sonido, "impulso");
  assert.equal(ea.semilla, eb.semilla, "one seed: the same variant and pitch on every page");
  assert.equal(ea.espacial, true, "with a place: it is heard where it happens, not in the head");
  const tr = a.tramos[0].t, medio = { x: (tr.x0 + tr.x1) / 2, z: (tr.z0 + tr.z1) / 2 };
  const donde = a.oido.ultimo!.donde!;
  assert.ok(Math.abs(donde.x - medio.x) < 0.2 && Math.abs(donde.z - medio.z) < 0.2, `at the middle of the way: ${JSON.stringify(donde)} vs ${JSON.stringify(medio)}`);
});

test("impulso: someone far away hears nothing and sees nothing; a second dash inside the cooldown makes no second sound", () => {
  const lejos = mundo(false); const [a, b] = lejos.gente;
  a.c.pedir([0, 127]); lejos.pump(4);
  assert.equal(suenan(b.s).length, 0, "beyond the range: no sound");
  assert.equal(b.tramos.length, 0);
  assert.equal(suenan(a.s).length, 1, "the dasher always hears it");
  assert.equal(a.c.pedir([0, 127]).ok, false, "the cooldown (2 s) is the simulation's and has not changed");
  lejos.pump(3);
  assert.equal(suenan(a.s).length, 1);
});

test("impulso: the page is told the way it went; others' glide waits for their late-drawn body; yours does not", () => {
  const w = mundo(); const [a, b] = w.gente;
  a.c.pedir([0, 127]); w.pump(4);
  assert.equal(a.tramos.length, 1, "told once (the echo of the server is not told again)");
  assert.equal(a.tramos[0].quien, a.s.entity);
  assert.equal(a.tramos[0].retraso, 0);
  assert.ok(Math.abs(a.tramos[0].t.z1 - a.tramos[0].t.z0 - IMPULSO_M) < 0.11);
  assert.equal(b.tramos.length, 1);
  assert.equal(b.tramos[0].quien, a.s.entity);
  assert.equal(b.tramos[0].retraso, RETRASO_AJENO_MS);
  assert.equal(b.tramos[0].quieto, false);
});

test("the shared sound is listed as the server's: the page never plays it by itself (D-048)", () => {
  assert.ok(COMPARTIDOS.includes("impulso"));
});
