// dardos: `retirar()` (the AR reset button, key R) takes my darts out of the board AT ONCE and closes a turn still running, so the
// next dart is the first of a new turn. Before: the darts of a turn left by themselves 6 s after its end, and a turn cut short
// kept counting (the next dart was dart 3 among the ones meant to go). A live match is never touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import type { GuestKeeper } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { FUERZA_IDEAL } from "../features/dardos/feature.ts";
import { crearDardos } from "../features/dardos/server.ts";
import type { Sitio } from "../features/dardos/server.ts";
import { crearCliente } from "../features/dardos/client.ts";

const sign = signer("una-clave-de-prueba-larga");
const SITIOS: Sitio[] = [{ id: "diana", nombre: "Diana", x: 10, z: 0, y: 0, radio: 3, remoto: true }];
const keeper = (): GuestKeeper & { token: string | null } => { const k = { token: null as string | null, load: () => k.token, save: (t: string) => { k.token = t; } }; return k; };

function mundo() {
  const inst = new Instance({ seed: 1, capacity: 4, k: 50, snapshotEvery: 2, features: [crearDardos({ sitios: SITIOS })], log: () => {}, identitySign: sign });
  const t = inst.join(0), cli = crearCliente();
  const s = new ClientSession(t, { identity: keeper(), features: cli.parts });
  const pump = (n = 1) => { for (let i = 0; i < n; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump(2); inst.sim.tf.cols.x[s.entity] = fx(8); inst.sim.tf.cols.z[s.entity] = 0; pump(12);
  const tirar = () => { assert.equal(cli.dardos.lanzar(0, 0.605, FUERZA_IDEAL, "diana").ok, true); pump(6); };
  return { cli, d: cli.dardos, pump, tirar };
}

test("retirar: two darts of a turn in course come out at once and the next dart starts a new turn", () => {
  const { d, pump, tirar } = mundo();
  tirar(); tirar();
  assert.equal(d.clavados().length, 2);
  assert.equal(d.tirando(), true);
  const avisos: string[] = []; d.alCambiar((q) => avisos.push(q));
  assert.equal(d.retirar().ok, true);
  assert.equal(d.clavados().length, 0, "gone at once, no timer");
  assert.ok(avisos.includes("clavados"), "the board is told");
  pump(6);
  assert.equal(d.tirando(), false, "the turn was closed on the server");
  tirar();
  assert.equal(d.estado().ultimo?.numero, 1, "the next dart is dart 1 of a new turn");
  assert.equal(d.clavados().length, 1);
});

test("retirar: after a finished turn the three darts leave now, not 6 s later", () => {
  const { d, pump, tirar } = mundo();
  tirar(); tirar(); tirar(); pump(4);
  assert.equal(d.tirando(), false);
  assert.equal(d.clavados().length, 3, "still in the board right after the turn");
  assert.equal(d.retirar().ok, true);
  assert.equal(d.clavados().length, 0);
  tirar();
  assert.equal(d.clavados().length, 1);
  assert.equal(d.estado().ultimo?.numero, 1);
});
