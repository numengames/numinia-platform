// MUL1: the crowd figures spread over the map instead of bunching round the entry point.
// dispersion.ts places them (pure, seeded); bots-mapa.ts reads a world folder into the map it places them on; a `Bot` with a
// home walks there and wanders round it. All of it headless: no browser, no network, no clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { repartir, medirReparto, transitable } from "../packages/instance/src/dispersion.ts";
import type { Mapa } from "../packages/instance/src/dispersion.ts";
import { Instance, Bot, HOGAR_RADIO_M } from "../packages/instance/src/index.ts";
import { TICK_HZ } from "../packages/sim/src/index.ts";
import { leerMapaMundo, hogaresDeMundo, aMundo } from "../packages/server/src/bots-mapa.ts";

const QA = fileURLToPath(new URL("../plantillas/qa-range", import.meta.url));
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const PLANO: Mapa = { limites: { x0: -50, z0: -50, x1: 50, z1: 50 }, solidos: [{ x0: -5, z0: -5, x1: 5, z1: 5 }], agua: [{ x0: 20, z0: -50, x1: 50, z1: 0 }], evitar: [{ x: 0, z: 10, r: 6 }] };

test("the QA world's map: bounds reach the six districts, four wall-like solids, the entry point is kept clear, a zone per big piece", () => {
  const m = leerMapaMundo(QA)!;
  assert.ok(m, "the template folder is a world");
  assert.ok(m.limites.x0 < -100 && m.limites.x1 > 75 && m.limites.z0 < -75 && m.limites.z1 > 85, `bounds reach the six districts round the plaza: ${JSON.stringify(m.limites)}`);
  assert.equal(m.solidos.length, 5, "colour wall, materials block, the two dummies and the downed-state guardian; the stairs and parkour are walked over");
  assert.equal(m.zonas!.length, 9, "one zone per big object (the districts' pieces, the ground pad and the two of the auditorium) plus the dummies' yard");
  assert.equal(transitable(m, 0, 2), false, "nobody appears on top of an arrival");
  assert.equal(transitable(m, 1, -57.5), false, "inside the materials block (games district, south)");
  assert.ok(transitable(m, 40, 5));
});

test("a rotated, scaled box lands where the object stands", () => {
  const b = aMundo({ x0: -1, z0: -2, x1: 1, z1: 2 }, { x: 10, z: 5, ry: 90, sx: 2 });
  assert.ok(Math.abs(b.x0 - 8) < 1e-9 && Math.abs(b.x1 - 12) < 1e-9 && Math.abs(b.z0 - 3) < 1e-9 && Math.abs(b.z1 - 7) < 1e-9, JSON.stringify(b));
});

test("figures keep their spacing: no two nearer than the spacing the plan reports, which is close to what was asked", () => {
  const m = leerMapaMundo(QA)!;
  const r = repartir(m, 24, { semilla: 7, zonaAdentro: HOGAR_RADIO_M });
  assert.equal(r.puntos.length, 24);
  const med = medirReparto(m, r.puntos);
  assert.ok(med.vecinoMin >= 10, `closest pair ${med.vecinoMin.toFixed(1)} m`);
  assert.ok(Math.abs(med.vecinoMin - r.espaciado) < 1e-9, "the reported spacing is the real one");
  assert.ok(r.espaciado >= 0.5 * r.pedido, `kept ${r.espaciado.toFixed(1)} of ${r.pedido.toFixed(1)} m`);
  assert.ok(med.vecinoMedio >= 15, `mean nearest neighbour ${med.vecinoMedio.toFixed(1)} m`);
});

test("figures stand only on walkable ground: inside the map, off solids and water, clear of the entry point", () => {
  for (const [m, n] of [[PLANO, 40], [leerMapaMundo(QA)!, 60]] as const) {
    const r = repartir(m, n, { semilla: 3 });
    assert.equal(r.puntos.length, n);
    for (const p of r.puntos) assert.ok(transitable(m, p.x, p.z), `(${p.x.toFixed(1)}, ${p.z.toFixed(1)}) is not walkable`);
  }
  const plano = repartir(PLANO, 40, { semilla: 3 }).puntos;
  assert.ok(plano.every((p) => dist(p, { x: 0, z: 10 }) >= 6), "the entry ring is clear");
  assert.ok(plano.every((p) => !(p.x > 19 && p.z < 1)), "no figure in the water");
});

test("it is deterministic: the same seed gives the same places, another seed gives others", () => {
  const m = leerMapaMundo(QA)!;
  const a = repartir(m, 30, { semilla: 11 }).puntos, b = repartir(m, 30, { semilla: 11 }).puntos, c = repartir(m, 30, { semilla: 12 }).puntos;
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.deepEqual(hogaresDeMundo(QA, 30, 11)!.puntos, hogaresDeMundo(QA, 30, 11)!.puntos);
});

test("every zone of the QA world gets a figure, even with few figures; nothing breaks with none or one", () => {
  const m = leerMapaMundo(QA)!;
  for (const n of [6, 8, 12, 24]) {
    const r = repartir(m, n, { semilla: 5, zonaAdentro: HOGAR_RADIO_M });
    const med = medirReparto(m, r.puntos);
    assert.equal(med.zonasConFigura, med.zonas, `${n} figures: ${med.zonasConFigura}/${med.zonas} zones`);
  }
  assert.equal(repartir(m, 0).puntos.length, 0);
  assert.equal(repartir(m, 1).puntos.length, 1);
  assert.equal(repartir({ limites: { x0: 0, z0: 0, x1: 4, z1: 4 }, solidos: [{ x0: -1, z0: -1, x1: 5, z1: 5 }] }, 5).puntos.length, 0, "a map with no ground gives nothing, and the caller keeps its old behaviour");
});

test("too small a map for the wanted spacing: the spacing is relaxed and the plan says so", () => {
  const r = repartir({ limites: { x0: 0, z0: 0, x1: 20, z1: 20 }, solidos: [] }, 50, { minDist: 10, semilla: 1 });
  assert.equal(r.puntos.length, 50);
  assert.equal(r.pedido, 10);
  assert.ok(r.espaciado < 10 && r.espaciado > 0, `kept ${r.espaciado}`);
});

test("spread is much better than bunching: the old wander versus homes, 24 bots, 90 s in a headless instance", () => {
  const plan = hogaresDeMundo(QA, 24, 1)!;
  const correr = (conHogar: boolean) => {
    const inst = new Instance({ seed: 42, capacity: 32, k: 50, snapshotEvery: 2, aparicion: { x: 0, z: 2, radio: 1 } });
    const bots = Array.from({ length: 24 }, (_, i) => new Bot(inst.join(i), 0x5eed + i * 7919, conHogar ? plan.puntos[i] : null));
    for (let t = 0; t < 90 * TICK_HZ; t++) { for (const b of bots) b.think(); inst.tick(); }
    for (const b of bots) b.t.flush?.();
    return { bots, med: medirReparto(plan.mapa, bots.map((b) => ({ x: b.x / 65536, z: b.z / 65536 }))) };
  };
  const antes = correr(false), despues = correr(true);
  assert.ok(despues.med.vecinoMedio > 2.5 * antes.med.vecinoMedio, `mean nearest neighbour ${antes.med.vecinoMedio.toFixed(1)} → ${despues.med.vecinoMedio.toFixed(1)} m`);
  assert.ok(despues.med.vecinoMin > 3 * antes.med.vecinoMin, `closest pair ${antes.med.vecinoMin.toFixed(1)} → ${despues.med.vecinoMin.toFixed(1)} m`);
  assert.ok(despues.med.celdasConFigura >= 2 * antes.med.celdasConFigura, `20 m cells with a figure ${antes.med.celdasConFigura} → ${despues.med.celdasConFigura} of ${despues.med.celdas}`);
  assert.ok(despues.med.zonasConFigura >= antes.med.zonasConFigura && despues.med.zonasConFigura === despues.med.zonas);
  // each bot stands inside its own wander ring
  despues.bots.forEach((b, i) => assert.ok(dist({ x: b.x / 65536, z: b.z / 65536 }, plan.puntos[i]) <= HOGAR_RADIO_M + 1.5, `bot ${i} is ${dist({ x: b.x / 65536, z: b.z / 65536 }, plan.puntos[i]).toFixed(1)} m from home`));
});

test("a bot with no home wanders exactly as before (same inputs for the same seed)", () => {
  const enviados = (hogar: null | undefined) => {
    const salida: number[] = [];
    const t = { sentBytes: 0, send: (b: Uint8Array) => { salida.push(...b); }, onMessage: () => {} };
    const bot = new Bot(t as never, 99, hogar as never);
    for (let i = 0; i < 400; i++) bot.think();
    return salida.join(",");
  };
  assert.equal(enviados(undefined), enviados(null));
  assert.ok(enviados(null).length > 100);
});
