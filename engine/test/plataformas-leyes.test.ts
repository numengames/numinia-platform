import { test } from "node:test";
import assert from "node:assert/strict";
import { fx, fxToFloat } from "../packages/core/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { gravedad, ritmo } from "../packages/sim/src/leyes.ts";
import { actualizarSolidos, admitePlataformas, BTN_JUMP, createSim, spawnAvatar, step } from "../packages/sim/src/index.ts";
import { crearEntorno } from "../features/entorno/server.ts";
import { crearCliente as environment } from "../features/entorno/client.ts";
import { fisicaActiva, leerLeyes } from "../features/entorno/leyes.ts";
import { crearDisparadores, leerDisparadores } from "../features/disparadores/server.ts";
import { crearCliente as buttons } from "../features/disparadores/client.ts";
import { crearMovedores } from "../features/movedores/server.ts";
import { leerMovedores } from "../features/movedores/feature.ts";
import { crearCliente as movers } from "../features/movedores/client.ts";

const zone = { x: 0, z: 0, ancho: 4, fondo: 4, gravedad: 5, iniciar: "on", restaurar: "off" };
const profile = { iniciar: "day", restaurar: "night", ritmo: 2, exposicion: 2,
  zonas: [zone, { ...zone, gravedad: 10, iniciar: "low", restaurar: "high" }] };

test("zone switches reject incomplete or ambiguous pairs", () => {
  for (const z of [{ ...zone, iniciar: "" }, { ...zone, restaurar: "day" }, { ...zone, iniciar: "high" }]) {
    const errors: string[] = [];
    assert.equal(leerLeyes({ ...profile, zonas: [z, profile.zonas[1]] }, m => errors.push(m)).fisica, "");
    assert.match(errors[0], /zonas/);
  }
});

test("authorized switches restore overlapping zones independently of light and global pace", () => {
  const d = buttons(), env = environment();
  const defs = leerDisparadores({ disparadores: ["on", "off", "low", "high", "day", "night"].map(id =>
    ({ id, tipo: "boton", nombre: id, x: 0, z: 0, receptores: [{ accion: "mueve", objeto: "marker" }] })) });
  assert.deepEqual(defs.problemas, []);
  let allowed = true;
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery: 1, puede: () => allowed,
    features: [crearEntorno(undefined, "en", profile), crearDisparadores({ disparadores: defs.disparadores })] });
  const t = inst.join(0), session = new ClientSession(t, { features: [env.part, ...d.parts], view: { label() {}, bounce() {}, place() {} } });
  const pump = () => { for (let i = 0; i < 6; i++) { t.flush(); inst.tick(); t.flush(); } };
  pump();
  inst.sim.tf.cols.x[session.entity] = inst.sim.tf.cols.z[session.entity] = 0;
  const press = (id: string) => { assert.ok(d.disparadores.pulsar(id).ok); pump(); };
  const g = () => gravedad(inst.sim, 0, 0);
  const light = () => session.features.stateOf("entorno").get("zona")!.exposicion;
  const base = light();
  press("day"); assert.equal(light(), 2); assert.equal(g(), fx(20 / 400));
  press("low"); assert.equal(g(), fx(10 / 400));
  press("on"); assert.equal(g(), fx(5 / 400));
  allowed = false; press("off"); assert.equal(g(), fx(5 / 400));
  allowed = true; press("off"); assert.equal(g(), fx(10 / 400)); assert.equal(light(), 2);
  assert.equal(ritmo(inst.sim, 0, 0, fx(1)), fx(2));
  press("night"); assert.equal(light(), base); assert.equal(g(), fx(10 / 400));
  assert.equal(ritmo(inst.sim, 0, 0, fx(1)), fx(1));
  press("high"); assert.equal(inst.sim.leyes, null);
});

const deck = { id: "deck", nombre: "Deck", modelo: "box", tipo: "vaiven", plataforma: true,
  ax: 0, ay: 1, az: 0, bx: 0, by: 2, bz: 0, sx: 2, sy: 0.1, sz: 2, duracion: 0.5 };
function ride(extra: object = {}, roof = false, snapshotEvery = 1) {
  const top = { ...deck, id: "roof", tipo: "interruptor", ay: 3, by: 3 };
  const list = leerMovedores({ movedores: [{ ...deck, ...extra }, ...(roof ? [top] : [])] });
  assert.deepEqual(list.problemas, []);
  const inst = new Instance({ seed: 1, capacity: 8, k: 4, snapshotEvery, features: [crearMovedores({ movedores: list.valor })] });
  const t = inst.join(0), m = movers();
  const s = new ClientSession(t, { features: m.parts, view: { label() {}, bounce() {}, place() {} } });
  const tick = () => { t.flush(); inst.tick(); t.flush(); };
  tick();
  const pos = inst.sim.tf.cols, e = s.entity;
  assert.ok(e >= 0); pos.x[e] = pos.z[e] = 0; pos.y[e] = fx(1);
  return { tick, pos, e, s, current: () => m.movedores.uno("deck")! };
}

test("a published ride between snapshots is not a walking stride", () => {
  const { tick, s, pos, e } = ride({ bx: 1, by: 1 }, false, 2);
  tick();
  const snapshots = s.stats.snapshots;
  tick();
  assert.equal(s.stats.snapshots, snapshots);
  s.tick(0, 0);
  assert.equal(s.selfPosition(1).x, fxToFloat(pos.x[e]));
  assert.equal(s.selfPosition(1).speed, 0);
  assert.equal(s.selfPosition(0).x, fxToFloat(pos.x[e]));
});

test("a matching platform snapshot preserves the predicted lateral stride", () => {
  const { tick, s, pos, e } = ride({ bx: 1, by: 1 });
  tick();
  const corrections = s.stats.corrections;
  s.tick(0, 127);
  const stride = s.selfPosition(1).speed;
  assert.ok(stride > 0);
  tick();
  assert.equal(s.selfPosition(1).z, fxToFloat(pos.z[e]));
  assert.equal(s.selfPosition(0).x, fxToFloat(pos.x[e]));
  assert.equal(s.selfPosition(1).speed, stride);
  assert.equal(s.stats.corrections, corrections);
});

test("a flush landing takes support at the centre, but a free edge still supports the toes", () => {
  const key = "movedores:deck";
  const box = { solido: true, bx0: -1, by0: 0.9, bz0: -1, bx1: 1, by1: 1, bz1: 1 };
  const dock = { ...box, bx0: 1, bx1: 4 };
  const slide = { ...box, bz0: -0.9, bz1: 1.1 };
  const sim = createSim(4, 1), e = spawnAvatar(sim, 0), pos = sim.tf.cols;
  pos.x[e] = fx(1.1); pos.y[e] = fx(1); pos.z[e] = 0;
  actualizarSolidos(sim, [[key, box], ["dock", dock]]);
  actualizarSolidos(sim, [[key, slide], ["dock", dock]]);
  assert.equal(pos.z[e], 0);
  actualizarSolidos(sim, [[key, slide]]);
  actualizarSolidos(sim, [[key, box]]);
  assert.equal(pos.z[e], fx(-1) - fx(-0.9));
});

test("walking onto and off a sliding deck transfers support without lateral drift", () => {
  const sim = createSim(4, 1), e = spawnAvatar(sim, 0), pos = sim.tf.cols;
  const key = "movedores:deck";
  const dock = { solido: true, bx0: 1, by0: 0, bz0: -4, bx1: 5, by1: 1, bz1: 4 };
  const deckAt = (z: number) => ({ ...dock, bx0: -1, bx1: 1, bz0: z - 1, bz1: z + 1 });
  pos.x[e] = fx(1.5); pos.y[e] = fx(1); pos.z[e] = 0;
  actualizarSolidos(sim, [[key, deckAt(0)], ["dock", dock]]);
  let expected = 0, aboard = false, transfers = 0;
  for (let i = 0; i < 32; i++) {
    step(sim, new Int32Array([e, i < 12 ? -127 : 127, 0, 0]));
    const onDeck = pos.x[e] <= fx(1);
    if (onDeck !== aboard) { transfers++; aboard = onDeck; }
    const next = deckAt((i + 1) / 50);
    if (aboard) expected += fx(next.bz0) - fx(deckAt(i / 50).bz0);
    assert.deepEqual(admitePlataformas(sim, [[key, next]]), [true]);
    actualizarSolidos(sim, [[key, next], ["dock", dock]]);
    assert.equal(pos.z[e], expected);
    assert.equal(pos.y[e], fx(1));
  }
  assert.equal(transfers, 2);
});

test("a lift carries both interpolation endpoints through repeated reversals", () => {
  const { tick, s, pos, e, current } = ride({}, false, 2);
  tick();
  const heights = new Set<number>();
  for (let i = 0; i < 100; i++) {
    tick(); s.tick(0, 0);
    const top = fx(current().y);
    heights.add(top);
    assert.equal(pos.y[e], top);
    assert.equal(s.selfPosition(0).y, fxToFloat(top));
    assert.equal(s.selfPosition(1).y, fxToFloat(top));
    assert.ok(s.selfPosition(1).grounded);
  }
  assert.ok(heights.has(fx(1)) && heights.has(fx(2)));
});

test("an elevator waits below a ceiling without consuming travel time and resumes when empty", () => {
  const { tick, pos, e, current } = ride({}, true);
  for (let i = 0; i < 12; i++) tick();
  assert.equal(fx(current().y), fx(1.2), `published deck: ${current().y}`);
  assert.equal(pos.y[e], fx(current().y));
  const y = current().y;
  pos.x[e] = fx(4); tick();
  assert.equal(fx(current().y), fx(y + 0.1));
});

test("a descending slab waits for a bystander even at its final step", () => {
  const { tick, pos, e, current } = ride({ ay: 2.7, by: 1.75 });
  pos.y[e] = 0;
  for (let i = 0; i < 12; i++) tick();
  assert.ok(current().y >= 1.8 && current().y < 1.95);
  assert.equal(current().lado, "entre");
  pos.x[e] = fx(4); tick(); assert.equal(current().lado, "b");
});

test("snapshots and platform state agree without doubling motion on the next input", () => {
  const { tick, pos, e, s, current } = ride({ bx: 1, by: 1 });
  for (let i = 0; i < 6; i++) {
    tick(); assert.equal(pos.x[e], fx(current().x - 1) + fx(1));
    s.tick(0, 0); assert.equal(s.selfPosition(1).x, fxToFloat(pos.x[e]));
  }
});

test("walking adds to the ride and jumping breaks contact on the same input", () => {
  const { tick, pos, e, s, current } = ride({ bx: 1, by: 1 });
  tick(); s.tick(0, 127); tick();
  assert.ok(pos.z[e] > 0);
  const x = pos.x[e];
  s.tick(0, 0, BTN_JUMP); tick();
  assert.ok(pos.y[e] > fx(1)); assert.equal(pos.x[e], x); assert.ok(fx(current().x) > x);
});

test("a jump detaches until landing, then a real server correction still wins", () => {
  const { tick, s, pos, e } = ride({ bx: 1, by: 1 });
  tick();
  const launch = pos.x[e];
  let landed = false;
  for (let i = 0; i < 32; i++) {
    s.tick(0, 0, i === 0 ? BTN_JUMP : 0);
    tick();
    assert.equal(s.selfPosition(1).x, fxToFloat(pos.x[e]));
    assert.equal(s.selfPosition(1).y, fxToFloat(pos.y[e]));
    if (pos.y[e] === fx(1)) { assert.ok(i > 0); landed = true; break; }
    assert.equal(pos.x[e], launch);
  }
  assert.ok(landed);
  const corrections = s.stats.corrections;
  pos.z[e] = fx(0.25);
  s.tick(0, 0); tick();
  assert.equal(s.stats.corrections, corrections + 1);
  assert.equal(s.selfPosition(0).z, 0.25);
  assert.equal(s.selfPosition(1).z, 0.25);
});

test("passive zones keep the legacy wire layout without a global switch", () => {
  const parsed = leerLeyes({ ritmo: 1.5, zonas: [{ x: 1, z: 2, ancho: 3, fondo: 4, gravedad: 8 }] }, assert.fail);
  assert.equal(fisicaActiva(parsed, true, []), "0,0,0,0,2000,150;100,200,300,400,800,150");
});

test("a rider cannot descend into a low solid and a diagonal correction over one metre never carries", () => {
  const sim = createSim(4, 1), e = spawnAvatar(sim, 0), pos = sim.tf.cols;
  pos.x[e] = pos.z[e] = 0; pos.y[e] = fx(1);
  const box = { solido: true, bx0: -1, by0: 0.9, bz0: -1, bx1: 1, by1: 1, bz1: 1 };
  const key = "movedores:deck";
  actualizarSolidos(sim, [[key, box], ["base", { ...box, by0: 0, by1: 0.85 }]]);
  assert.deepEqual(admitePlataformas(sim, [[key, { ...box, by0: 0.8, by1: 0.9 }]]), [true]);
  assert.deepEqual(admitePlataformas(sim, [[key, { ...box, by0: 0.7, by1: 0.8 }]]), [false]);
  actualizarSolidos(sim, [[key, { ...box, bx0: -0.2, bz0: -0.2, bx1: 1.8, bz1: 1.8 }]]);
  assert.equal(pos.x[e], 0); assert.equal(pos.z[e], 0);
});
