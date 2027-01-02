// MIS-026 over a real connection: two clients on 127.0.0.1 with latency counted in ticks (test/util/red-latencia.ts). Not a load test.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { crearMovedores } from "../features/movedores/server.ts";
import { leerMovedores } from "../features/movedores/feature.ts";
import { crearCliente } from "../features/movedores/client.ts";
import { redLocal, type Red } from "./util/red-latencia.ts";

const base = { nombre: "Deck", modelo: "box", tipo: "vaiven", plataforma: true, sx: 2, sy: 0.1, sz: 2, duracion: 2, espera: 1 };
const slide = { ...base, id: "x", ax: -3, ay: 1, az: 0, bx: 3, by: 1, bz: 0 };
const lift = { ...base, id: "x", ax: 0, ay: 1, az: 0, bx: 0, by: 4, bz: 0 };
const cross = { ...base, id: "z", ax: 0, ay: 1, az: -3, bx: 0, by: 1, bz: 3 };
const REDES: Red[] = [{ retardo: 0 }, { retardo: 6 }, { retardo: 3, atasco: 4 }];

let ms = 0;
mock.method(performance, "now", () => ms);

/** One passenger on deck «x» (a), one watcher (b). `block`: b stands in the deck's way until tick 150. `late`: b connects at that tick. */
async function viaje(decks: typeof slide[], red: Red, o: { block?: boolean; late?: number } = {}) {
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 2, features: [crearMovedores({ movedores: leerMovedores({ movedores: decks }).valor })] });
  const net = await redLocal(inst);
  try {
    const ma = crearCliente(), mb = crearCliente();
    const a = await net.entra(ma.parts, red);
    let b = o.late ? undefined : await net.entra(mb.parts, red);
    const paso = async (f = () => {}) => { ms += 50; await net.paso(f); };
    const { x, y, z } = inst.sim.tf.cols;
    const poner = (e: number, px: number, py: number, pz: number) => { x[e] = fx(px); y[e] = fx(py); z[e] = fx(pz); };
    const estado = (id: string) => new Map(inst.features.allState()).get(`movedores:${id}`) as unknown as { x: number; y: number; z: number; marcha: boolean };
    for (let i = 0; i < 2; i++) await paso(); // the decks hold for 20 ticks at the start: board now
    const e = inst.conns[0].entity;
    poner(e, decks[0].ax, decks[0].ay, decks[0].az);
    if (b) poner(inst.conns[1].entity, o.block ? 0 : 10, 0, o.block ? 0 : 10);
    let visto = 0, detenidos = 0;
    for (let i = 0; i < 300; i++) {
      if (o.late === i) b = await net.entra(mb.parts, red);
      if (o.late && i === o.late + 2 * red.retardo + 8) poner(inst.conns[1].entity, 10, 0, 10);
      if (o.block && i === 150) { const s = estado("x"); assert.ok(s.marcha && s.x < -0.5, "the deck waits for the person in its way"); poner(inst.conns[1].entity, 10, 0, 10); }
      const antes = decks.map((d) => estado(d.id));
      await paso(() => { a.tick(0, 0); b?.tick(0, 0); });
      const ahora = decks.map((d) => estado(d.id));
      if (ahora.some((s, j) => s.marcha && antes[j].marcha && s.x === antes[j].x && s.z === antes[j].z && s.y === antes[j].y)) detenidos++;
      if (decks.length > 1) assert.ok(Math.abs(ahora[0].x - ahora[1].x) >= 1.98 || Math.abs(ahora[0].z - ahora[1].z) >= 1.98, `tick ${i}: the decks never go through each other`);
      const d = ahora[0];
      assert.ok(Math.abs(fxToFloat(x[e]) - d.x) < 0.02 && Math.abs(fxToFloat(y[e]) - d.y) < 0.02, `tick ${i}: the server keeps the passenger aboard`);
      if (i < 40) continue;
      const va = ma.movedores.uno("x")!, yo = a.selfPosition(1);
      assert.ok(Math.abs(yo.x - va.x) < 0.02 && Math.abs(yo.y - va.y) < 0.02, `tick ${i}: the passenger predicts itself on its deck`);
      if (!b || (o.late && i < o.late + 40)) continue;
      const vb = mb.movedores.uno("x")!, otro = b.remotePositions(ms).find((r) => r.id === e)!;
      assert.ok(otro && Math.abs(otro.x - vb.x) < 0.05 && Math.abs(otro.y - vb.y) < 0.05, `tick ${i}: the watcher draws the passenger on the deck it draws (${otro?.x}, ${otro?.y} vs ${vb.x}, ${vb.y})`);
      assert.ok(otro.speed < 0.3, `tick ${i}: a passenger standing still is not walking (${otro.speed} m/s; the rest is the wire's rounding)`);
      visto++;
    }
    assert.ok(visto > 100, "the watcher really looked");
    return detenidos;
  } finally { net.cerrar(); }
}

for (const red of REDES) {
  const n = `latency ${red.retardo} ticks${red.atasco ? ` + stalls of ${red.atasco}` : ""}`;
  test(`passenger on a sliding deck and on a lift, ${n}`, async () => { await viaje([slide], red); await viaje([lift], red); });
  test(`a deck waits for a person, ${n}`, async () => { assert.ok(await viaje([slide], red, { block: true }) > 20); });
  test(`two decks cross: one waits, ${n}`, async () => { assert.ok(await viaje([slide, cross], red) > 0); });
  test(`late entry sees the passenger aboard, ${n}`, async () => { await viaje([slide], red, { late: 55 }); });
}
