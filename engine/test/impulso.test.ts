// impulso (sim 10): the dash is a 6 m teleport along the ground, 2 s apart. The page sends it inside its own input (BTN_IMPULSO + heading) and
// predicts it; an agent asks with the intent. Either way the simulation decides, the server tells those within 40 m where it went (the page
// draws a trail) and tells the person why not when it cannot. Headless: an in-memory world, pages pumped by ticks, the page's loop emulated.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { BTN_JUMP, getBody, setSolids } from "../packages/sim/src/index.ts";
import { crearImpulso, ENFRIAMIENTO_TICKS, MOTIVOS } from "../features/impulso/server.ts";
import { crearImpulsoCliente } from "../features/impulso/client.ts";
import { IMPULSO_M } from "../features/impulso/feature.ts";
import { crearRumbo } from "../apps/plaza/impulso-rumbo.ts";
import { BTN_IMPULSO } from "../packages/sim/src/index.ts";
import { keeper } from "./util/base.ts";

type Estela = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };

function mundo(n = 2) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearImpulso()], log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const gente = Array.from({ length: n }, (_, i) => {
    const t = inst.join(i), c = crearImpulsoCliente();
    const rechazos: string[] = [], vistos: number[][] = [], estelas: Estela[] = [], dichos: string[] = [];
    const s = new ClientSession(t, { features: [c.part], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, estela: (e) => estelas.push(e), announce: (a) => dichos.push(a.text) } });
    s.features.tap((f, e, m) => { if (f === "impulso" && e === "rechazado") rechazos.push(String(m.motivo)); });
    c.impulso.alImpulsar((q, dx, dz) => vistos.push([q, dx, dz]));
    c.impulso.restante = () => s.predicho().imp;
    return { t, s, c: c.impulso, rechazos, vistos, estelas, dichos };
  });
  /** The page's loop (apps/plaza/main.ts): take the dash asked since the last tick, send it with the input, then tell the feature what the prediction did. */
  const tickPagina = (g: (typeof gente)[number], mx = 0, mz = 0, botones = 0) => {
    const r = g.c.tomar(), antes = r ? g.s.predicho() : null;
    g.s.tick(r ? r[0] : mx, r ? r[1] : mz, r ? botones | BTN_IMPULSO : botones);
    if (antes) g.c.tras(antes, g.s.predicho());
    g.t.flush();
  };
  const pump = (ticks = 1, botones = 0, mx = 0, mz = 0) => { for (let k = 0; k < ticks; k++) { for (const g of gente) tickPagina(g, mx, mz, botones); inst.tick(); for (const g of gente) g.t.flush(); } };
  pump(4);
  const pos = (i: number) => { const b = getBody(inst.sim, gente[i].s.entity); return { x: fxToFloat(b.x), y: fxToFloat(b.y), z: fxToFloat(b.z) }; };
  return { inst, gente, pump, pos };
}

test("impulso (page): one press moves 6 m at once, the page lands where the server does, and the trail is drawn once", () => {
  const w = mundo(); const [a, b] = w.gente;
  w.pump(15); // the server learns who is near whom every half second
  const p0 = w.pos(0);
  assert.deepEqual(a.c.pedir([127, 0]), { ok: true });
  w.pump(1);
  const p1 = w.pos(0);
  assert.ok(Math.abs(p1.x - p0.x - IMPULSO_M) < 0.01, `one tick: ${p1.x - p0.x} m`);
  assert.ok(Math.abs(p1.z - p0.z) < 0.01 && p1.y === 0);
  w.pump(10);
  const yo = a.s.predicho();
  assert.ok(Math.abs(yo.x - p1.x) < 0.01, `the page predicted the same end: ${yo.x} vs ${p1.x}`);
  assert.equal(a.estelas.length, 1, "own trail drawn once (the echo of the server is not drawn again)");
  assert.ok(Math.abs(a.estelas[0].x1 - a.estelas[0].x0 - IMPULSO_M) < 0.01 && a.estelas[0].y0 === 0);
  assert.equal(Math.abs(w.pos(1).x - w.pos(0).x) > 40, true, "the spawn spots are far apart");
  assert.deepEqual(b.estelas, [], "someone beyond 40 m sees nothing");
  assert.deepEqual(a.rechazos, []);
});

test("impulso (page): someone near sees the trail from the event, from where it started to where it ended", () => {
  const w = mundo(2); const [a, b] = w.gente;
  w.pump(2);
  // put both next to each other (the sim, not a feature: this test is about who is told)
  for (const g of w.gente) { w.inst.sim.tf.cols.x[g.s.entity] = fx(g === a ? 0 : 3); w.inst.sim.tf.cols.z[g.s.entity] = fx(0); w.inst.sim.tf.cols.y[g.s.entity] = 0; }
  w.pump(15);
  const x0 = w.pos(0).z;
  a.c.pedir([0, 127]); w.pump(3);
  assert.equal(b.estelas.length, 1);
  const e = b.estelas[0];
  assert.ok(Math.abs(e.z0 - x0) < 0.11 && Math.abs(e.z1 - e.z0 - IMPULSO_M) < 0.11, JSON.stringify(e));
  assert.deepEqual(b.vistos[0].slice(1), [0, 127], "the listener hears the heading");
});

test("impulso (page): the cooldown is 2 s; pressing early is refused AND said on the page, nothing is sent; then it works", () => {
  const w = mundo(1); const [a] = w.gente;
  a.c.pedir([127, 0]); w.pump(1);
  const x1 = w.pos(0).x;
  w.pump(5);
  assert.ok(a.c.restanteMs() > 0 && a.c.restanteMs() <= 2000, `shown ${a.c.restanteMs()} ms`);
  const r = a.c.pedir([127, 0]);
  assert.equal(r.ok, false); assert.ok(!r.ok && /recarga|recharging/.test(r.why));
  assert.equal(a.dichos.length, 1, "told through the aria-live region");
  w.pump(2); assert.equal(w.pos(0).x, x1, "nothing moved");
  w.pump(ENFRIAMIENTO_TICKS);
  assert.equal(a.c.restanteMs(), 0);
  assert.deepEqual(a.c.pedir([127, 0]), { ok: true }); w.pump(1);
  assert.ok(w.pos(0).x - x1 > 5.9);
  assert.equal(a.estelas.length, 2);
});

test("impulso (page): no direction is no dash; a long vector goes the same 6 m", () => {
  const w = mundo(1); const [a] = w.gente;
  assert.equal(a.c.pedir(null).ok, false); assert.equal(a.c.pedir([0, 0]).ok, false);
  assert.equal(a.c.tomar(), null, "nothing was latched");
  const z0 = w.pos(0).z;
  a.c.pedir([0, -300]); w.pump(1);
  assert.ok(Math.abs(z0 - w.pos(0).z - IMPULSO_M) < 0.01, "a long vector goes the same 6 m");
});

test("impulso (page): in the air the press does nothing and says so; the cooldown is not spent", () => {
  const w = mundo(1); const [a] = w.gente;
  w.pump(1, BTN_JUMP); w.pump(1);
  assert.ok(w.pos(0).y > 0.1);
  a.c.pedir([127, 0]); w.pump(1);
  assert.equal(a.estelas.length, 0); assert.equal(a.dichos.length, 1);
  assert.equal(a.c.restanteMs(), 0);
});

test("impulso (page): it is predicted: no correction after the first snapshot, standing or running", () => {
  const w = mundo(1); const [a] = w.gente;
  w.pump(20); const antes = a.s.stats.corrections;
  a.c.pedir([127, 0]); w.pump(60);
  const parado = a.s.stats.corrections - antes;
  assert.ok(parado <= 1, `corrections during and after a standing dash: ${parado}`);
  const w2 = mundo(1); const [b] = w2.gente;
  w2.pump(20, 2, 0, -127); const antes2 = b.s.stats.corrections;
  b.c.pedir([0, -127]); w2.pump(30, 2, 0, -127); w2.pump(60);
  const corriendo = b.s.stats.corrections - antes2;
  assert.ok(corriendo <= 1, `corrections during and after a dash on the run: ${corriendo}`);
  const srv = getBody(w2.inst.sim, b.s.entity), yo = b.s.selfPosition(1);
  assert.ok(Math.abs(yo.z - srv.z / 65536) < 0.01, `the page ends where the server does: ${yo.z} vs ${srv.z / 65536}`);
  console.log(`# corrections: standing ${parado}, running ${corriendo}`);
});

test("impulso (intent, for an agent): the server asks the simulation; 6 m, the near are told, too soon / in the air / no direction are refused with the reason", () => {
  const w = mundo(1); const [a] = w.gente;
  const dash = (dx: number, dz: number) => { a.s.features.send("impulso", "impulso", { dx, dz }); };
  const z0 = w.pos(0).z;
  dash(0, -127); w.pump(3);
  assert.ok(Math.abs(z0 - w.pos(0).z - IMPULSO_M) < 0.01, `z moved ${z0 - w.pos(0).z}`);
  assert.equal(a.estelas.length, 1, "told, and drawn (this page sent no dash of its own)");
  dash(0, -127); w.pump(2);
  assert.deepEqual(a.rechazos, [MOTIVOS.recarga]);
  w.pump(ENFRIAMIENTO_TICKS);
  dash(0, 0); w.pump(2);
  assert.deepEqual(a.rechazos, [MOTIVOS.recarga, MOTIVOS.sin]);
  w.pump(1, BTN_JUMP); w.pump(1);
  dash(127, 0); w.pump(2);
  assert.deepEqual(a.rechazos, [MOTIVOS.recarga, MOTIVOS.sin, MOTIVOS.aire]);
});

test("impulso (intent): a wall right in front: nothing moves and the person is told there is no room", () => {
  const w = mundo(1); const [a] = w.gente;
  w.pump(2);
  const x = w.pos(0).x, z = w.pos(0).z;
  setSolids(w.inst.sim, Int32Array.from([x + 0.6, 0, z - 3, x + 3, 3, z + 3].map(fx)));
  a.s.features.send("impulso", "impulso", { dx: 127, dz: 0 }); w.pump(6);
  assert.deepEqual(a.rechazos, [MOTIVOS.sitio]);
  assert.ok(Math.abs(w.pos(0).x - x) < 0.01);
  assert.equal(a.estelas.length, 0);
  a.s.features.send("impulso", "impulso", { dx: -127, dz: 0 }); w.pump(3);
  assert.ok(x - w.pos(0).x > 5.9, "the way behind is free, and the refusal did not cost the cooldown");
});

test("impulso (page): the direction is the last push of the stick, or the camera's front before any", () => {
  const r = crearRumbo();
  assert.deepEqual(r.dar(0), [0, -127]);
  r.ejes(0, 0); assert.deepEqual(r.dar(0), [0, -127], "no push: no change");
  r.ejes(100, 20); r.ejes(0, 0); assert.deepEqual(r.dar(1.2), [100, 20], "the last push stays, whatever the camera does");
});
