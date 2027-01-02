// impulso (sim 10), the reason the browser leg turns the camera half a turn before its second dash (tools/e2e-piernas/impulso.mjs): the spawn spot is
// random and the plaza has walls, so 6 m more the same way may have little or no room (measured: 0.7 m and 2 m in two runs of eight, the same in the
// base and in the round-4 harness), whereas the way back is the 6 m the body just crossed. Headless, in memory, no browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";
import { getBody, setSolids } from "../packages/sim/src/index.ts";
import { crearImpulso, ENFRIAMIENTO_TICKS } from "../features/impulso/server.ts";
import { crearImpulsoCliente } from "../features/impulso/client.ts";
import { IMPULSO_M } from "../features/impulso/feature.ts";
import { keeper } from "./util/base.ts";


function mundo() {
  const inst = new Instance({ seed: 1, capacity: 8, k: 50, snapshotEvery: 2, features: [crearImpulso()], log: () => {}, identitySign: signer("una-clave-de-prueba-larga") });
  const t = inst.join(0), c = crearImpulsoCliente();
  const s = new ClientSession(t, { features: [c.part], identity: keeper(), view: { label() {}, bounce() {}, lleva() {}, estela() {}, announce() {} } });
  const pump = (n: number) => { for (let k = 0; k < n; k++) { s.tick(0, 0, 0); t.flush(); inst.tick(); t.flush(); } };
  pump(4);
  const pos = () => { const b = getBody(inst.sim, s.entity); return { x: fxToFloat(b.x), z: fxToFloat(b.z) }; };
  const dash = (dx: number, dz: number) => { s.features.send("impulso", "impulso", { dx, dz }); };
  return { inst, pump, pos, dash };
}

test("impulso (the leg's second dash): with a wall 1 m past the landing spot the same way is cut short, and the way back is the full 6 m to the start", () => {
  const w = mundo();
  w.pump(2);
  const p0 = w.pos();
  w.dash(127, 0); w.pump(3);
  const p1 = w.pos();
  assert.ok(Math.abs(p1.x - p0.x - IMPULSO_M) < 0.01, `first dash: ${p1.x - p0.x} m`);
  // the wall of the plaza the spawn spot was next to: its face 1 m past where the body stands
  setSolids(w.inst.sim, Int32Array.from([p1.x + 1, 0, p1.z - 3, p1.x + 3, 3, p1.z + 3].map(fx)));
  w.pump(ENFRIAMIENTO_TICKS + 2);
  w.dash(127, 0); w.pump(3);
  const adelante = w.pos().x - p1.x;
  assert.ok(adelante < 3, `the same way has no room for what the leg asks (more than 3 m): moved ${adelante} m`);
  // whether that press moved the body (less than the leg's 3 m) or not, the way back after the cooldown is free and complete
  w.pump(ENFRIAMIENTO_TICKS + 2);
  const antes = w.pos();
  w.dash(-127, 0); w.pump(3);
  const atras = antes.x - w.pos().x;
  assert.ok(atras > 3, `the way back moves more than the leg's 3 m: ${atras} m`);
  assert.ok(atras > IMPULSO_M - 0.01, `and all of the 6 m, over ground already crossed: ${atras} m`);
});
