// A jump on a moving deck over a real connection with latency (test/util/red-latencia.ts). The server takes the jump a round trip later and
// the deck keeps carrying the body meanwhile, so the page is corrected at every snapshot: that is the contract, and the count is not asserted.
// What the picture must not do: lose the tick's stride when a snapshot lands between two page ticks (it jumped ahead and froze).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { fx } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { BTN_JUMP } from "../packages/sim/src/index.ts";
import { crearMovedores } from "../features/movedores/server.ts";
import { leerMovedores } from "../features/movedores/feature.ts";
import { crearCliente } from "../features/movedores/client.ts";
import { redLocal, type Red } from "./util/red-latencia.ts";

const base = { id: "x", nombre: "Deck", modelo: "box", tipo: "vaiven", plataforma: true, sx: 2, sy: 0.1, sz: 2, duracion: 2, espera: 1 };
const slide = { ...base, ax: -3, ay: 1, az: 0, bx: 3, by: 1, bz: 0 };
const lift = { ...base, ax: 0, ay: 1, az: 0, bx: 0, by: 4, bz: 0 };
const EJES = ["x", "y", "z"] as const;

let ms = 0;
mock.method(performance, "now", () => ms);

async function salta(deck: typeof slide, red: Red) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 2, features: [crearMovedores({ movedores: leerMovedores({ movedores: [deck] }).valor })] });
  const net = await redLocal(inst);
  try {
    const a = await net.entra(crearCliente().parts, red);
    const paso = async (f = () => {}) => { ms += 50; await net.paso(f); };
    for (let i = 0; i < 2; i++) await paso();
    const e = inst.conns[0].entity, { x, y, z } = inst.sim.tf.cols;
    x[e] = fx(deck.ax); y[e] = fx(deck.ay); z[e] = fx(deck.az);
    let cortas = 0;
    const s = a as unknown as { reconcile(server: unknown, ack: number): void }, original = s.reconcile.bind(a);
    s.reconcile = (server, ack) => {
      const p = a.selfPosition(0), c = a.selfPosition(1), n = a.stats.corrections;
      original(server, ack);
      const q = a.selfPosition(0), d = a.selfPosition(1);
      // A platform's own step also moves both ends of the stride, and counts as no correction.
      if (a.stats.corrections === n || Math.hypot(d.x - c.x, d.y - c.y, d.z - c.z) > 0.5) return;
      cortas++;
      for (const k of EJES) assert.ok(Math.abs((d[k] - q[k]) - (c[k] - p[k])) < 1e-4, `the stride survives a short correction (${k}: ${c[k] - p[k]} -> ${d[k] - q[k]})`);
    };
    for (let i = 0; i < 200; i++) await paso(() => a.tick(0, 0, i === 50 || i === 130 ? BTN_JUMP : 0));
    return cortas;
  } finally { net.cerrar(); }
}

for (const [nombre, deck] of [["sliding deck", slide], ["lift", lift]] as const) {
  test(`jumping on a ${nombre}, latency 6 ticks: a correction keeps the drawn stride`, async () => { assert.ok(await salta(deck, { retardo: 6 }) > 0, "there were corrections to look at"); });
}
