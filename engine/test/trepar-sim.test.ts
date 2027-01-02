// TRE1 (sim 11): climbing is decided by the simulation, from the input alone (nothing is stored in the body), only where the world's
// switch is on and the thing is flagged `trepable`; and a body inside a solid is put outside instead of staying stuck.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createSim, spawnAvatar, step, setSolids, solidsFrom, trepablesFrom, setTrepar, getBody, setBody, groundHeight, dentroDeSolido, stateHash,
  INPUT_STRIDE, BTN_JUMP, BTN_TREPAR, TREPAR_V, STEP_UP, BODY_HEIGHT,
} from "../packages/sim/src/index.ts";
import { fx } from "../packages/core/src/index.ts";

const M = (v: number) => v / 65536;
type Valores = [string, Record<string, unknown>][];
const caja = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, extra: Record<string, unknown> = {}) => ({ solido: true, bx0: x0, by0: y0, bz0: z0, bx1: x1, by1: y1, bz1: z1, ...extra });
const INTERRUPTOR: [string, Record<string, unknown>] = ["trepar:mundo", { activa: true }];

/** A world with a 3 m block at x 5…8, z -2…2 (its west face at x = 5, facing the spawn), climbable or not; a body at (4.6, 0, 0), a hand's reach from the face. */
function mundo(valores: Valores, interruptor: boolean) {
  const todos: Valores = interruptor ? [INTERRUPTOR, ...valores] : valores;
  const s = createSim(4, 9);
  const e = spawnAvatar(s, 0);
  setSolids(s, solidsFrom(todos));
  setTrepar(s, trepablesFrom(todos));
  setBody(s, e, { ...getBody(s, e), x: fx(4.6), y: 0, z: fx(0), vy: 0 });
  return { s, e };
}
const entrada = (e: number, mx: number, mz: number, botones = 0) => Int32Array.from([e, mx, mz, botones]);
function correr(s: ReturnType<typeof createSim>, e: number, mx: number, mz: number, botones: number, ticks: number) {
  for (let t = 0; t < ticks; t++) step(s, entrada(e, mx, mz, botones));
  return getBody(s, e);
}
const BLOQUE: Valores = [["b1", caja(5, 0, -2, 8, 3, 2, { trepable: true })]];

test("sim 11: the switch off (or nothing flagged) means no climbing at all: trepablesFrom is null and a push stays a wall", () => {
  assert.equal(trepablesFrom(BLOQUE), null, "no switch in the state: off");
  assert.equal(trepablesFrom([[INTERRUPTOR[0], { activa: false }], ...BLOQUE]), null, "switch off");
  assert.equal(trepablesFrom([INTERRUPTOR, ["b2", caja(5, 0, -2, 8, 3, 2)]]), null, "switch on but no thing flagged");
  const { s, e } = mundo(BLOQUE, false);
  const b = correr(s, e, 127, 0, 0, 200);
  assert.equal(b.y, 0, "never leaves the ground");
  assert.ok(M(b.x) < 5, `stopped at the wall: x ${M(b.x)}`);
  assert.equal(s.trepas.length, 0);
});

test("sim 11: pushing into a flagged face climbs it at TREPAR_V and mantles onto the top; the climb is read from the input only", () => {
  const { s, e } = mundo(BLOQUE, true);
  const ys: number[] = [];
  let corona = -1;
  for (let t = 0; t < 120; t++) {
    step(s, entrada(e, corona < 0 ? 127 : 0, 0)); // the stick is let go once on top
    ys.push(getBody(s, e).y);
    if (corona < 0 && s.trepas.length >= 5 && s.trepas[1] === 2) corona = t;
  }
  const subidas = ys.slice(0, 20).filter((y, i) => i > 0 && y > ys[i - 1]);
  assert.ok(subidas.length >= 15, "goes up tick after tick");
  assert.equal(ys[10] - ys[9], TREPAR_V, "at the fixed speed (1.5 m/s: 0.075 m per tick)");
  const b = getBody(s, e);
  assert.equal(M(b.y), 3, "stands on the top");
  assert.ok(M(b.x) > 5 && M(b.x) < 8, `over the block, not beside it: x ${M(b.x)}`);
  assert.ok(corona > 0 && corona < 45, `mantled after ${corona} ticks (3 m at 1.5 m/s is 40 ticks)`);
  assert.equal(b.vy, 0); assert.equal(b.air, 0);
  assert.equal(b.y, groundHeight(b.x, b.z, s, b.y), "standing on the top, on the ground there");
  assert.equal(dentroDeSolido(s, e), false);
});

test("sim 11: the button alone climbs; the stick away from the face goes down; jump lets go (a ground jump from the wall)", () => {
  const { s, e } = mundo(BLOQUE, true);
  // button with the stick at rest: up
  let b = correr(s, e, 0, 0, BTN_TREPAR, 20);
  assert.ok(M(b.y) > 1.4 && M(b.y) < 1.6, `20 ticks of the button: about 1.5 m, got ${M(b.y)}`);
  // button with the stick pushed away (west): down, to the floor
  b = correr(s, e, -127, 0, BTN_TREPAR, 40);
  assert.equal(b.y, 0, "came down to the ground");
  // climb a little, let go with a jump: rises as a ground jump from the wall, then falls to the floor
  correr(s, e, 127, 0, 0, 10);
  const y0 = getBody(s, e).y;
  step(s, entrada(e, 127, 0, BTN_JUMP));
  const j = getBody(s, e);
  assert.ok(j.vy > 0, "jumping off the wall: rising");
  assert.ok(M(j.y) > M(y0), "from where it hung");
  b = correr(s, e, -127, 0, 0, 60);
  assert.equal(b.y, 0, "back on the floor");
});

test("sim 11: only flagged things are climbed, and a body can still walk UNDER a raised block", () => {
  const sinMarca: Valores = [["b1", caja(5, 0, -2, 8, 3, 2)]];
  const a = mundo(sinMarca, true), r = correr(a.s, a.e, 127, 0, 0, 100);
  assert.equal(r.y, 0, "a wall with no flag is not climbed even with the switch on");
  // a raised slab 2.0…3.0 m, flagged: a standing body (1.7 m) walks beneath it, nothing climbs, nobody is put anywhere
  const alto: Valores = [["b1", caja(5, 2, -2, 8, 3, 2, { trepable: true })]];
  const u = mundo(alto, true), x = correr(u.s, u.e, 127, 0, 0, 100);
  assert.ok(M(x.x) > 8, `walked right through under it: x ${M(x.x)}`);
  assert.equal(x.y, 0);
  assert.equal(u.s.trepas.length, 0);
  assert.equal(u.s.liberados.length, 0);
});

test("sim 11: a block with no room on top (a ceiling slab over the edge): hangs, never goes through", () => {
  const conTecho: Valores = [["b1", caja(5, 0, -2, 8, 3, 2, { trepable: true })], ["t1", caja(4, 3.9, -3, 9, 4.2, 3)]];
  const { s, e } = mundo(conTecho, true);
  const b = correr(s, e, 127, 0, 0, 120);
  assert.ok(M(b.y) <= 3 + 1e-6, `never above the block's top: ${M(b.y)}`);
  assert.equal(dentroDeSolido(s, e), false);
});

test("sim 11: climbing is not a mode: two worlds given the same inputs end with the same bytes (what the page's prediction relies on)", () => {
  const a = mundo(BLOQUE, true), b = mundo(BLOQUE, true);
  const guion = [[127, 0, 0], [127, 0, 0], [0, 0, BTN_TREPAR], [-127, 0, BTN_TREPAR], [127, 0, BTN_JUMP], [127, 0, 0]] as const;
  for (let t = 0; t < 180; t++) { const [mx, mz, bt] = guion[t % guion.length]; step(a.s, entrada(a.e, mx, mz, bt)); step(b.s, entrada(b.e, mx, mz, bt)); }
  assert.equal(stateHash(a.s), stateHash(b.s));
});

test("sim 11 (stuck): a thing placed over someone standing does not trap them: they are put outside at once", () => {
  const { s, e } = mundo([], false);
  setBody(s, e, { ...getBody(s, e), x: fx(0), z: fx(10), y: 0 });
  setSolids(s, solidsFrom([["caja", caja(-0.8, 0, 9.2, 0.8, 1.2, 10.8)]])); // the box appears around the avatar
  assert.equal(dentroDeSolido(s, e), true, "inside it");
  step(s, entrada(e, 0, -127));
  assert.equal(dentroDeSolido(s, e), false, "outside after one step");
  assert.equal(s.liberados.length, 7, "and the step says it moved the body");
  assert.equal(s.liberados[0], e);
  const b = getBody(s, e);
  assert.ok(Math.abs(M(b.x)) > 0.8 || M(b.z) < 9.2 || M(b.z) > 10.8, "clear of the box");
});

test("sim 11 (stuck): deep inside a big block with every way blocked, and standing still, the body still comes out", () => {
  const { s, e } = mundo([["gran", caja(10, 0, 10, 14, 2, 14)]], false);
  setBody(s, e, { ...getBody(s, e), x: fx(12), z: fx(12), y: 0 }); // the very middle: 2 m from every side
  step(s, entrada(e, 0, 0));
  assert.equal(dentroDeSolido(s, e), false);
  assert.equal(s.liberados.length, 7);
});

test("sim 11 (stuck): walking off a ledge with half the body over the edge never leaves the body inside the ledge", () => {
  const { s, e } = mundo([["cornisa", caja(10, 0, -5, 14, 1.5, 5)]], false);
  setBody(s, e, { ...getBody(s, e), x: fx(10.2), z: fx(0), y: fx(1.5) }); // on top, near the west edge
  let dentro = 0;
  for (let t = 0; t < 60; t++) { step(s, entrada(e, -127, 0)); if (dentroDeSolido(s, e)) dentro++; }
  assert.equal(dentro, 0, "never inside the ledge, tick by tick");
  assert.equal(getBody(s, e).y, 0, "ends on the floor");
});

test("sim 11 (stuck): nothing changes for a world with no geometry — the liberation never runs and the outputs stay empty", () => {
  const s = createSim(4, 1), e = spawnAvatar(s, 0);
  for (let t = 0; t < 50; t++) step(s, entrada(e, 100, -50, t % 7 === 0 ? BTN_JUMP : 0));
  assert.equal(s.liberados.length, 0); assert.equal(s.trepas.length, 0);
  void STEP_UP; void BODY_HEIGHT; void INPUT_STRIDE;
});

// ---- the QA world's own data (plantillas/qa-range/datos/objetos.jsonl): its blocks and its collision mesh ----
import { readFileSync, existsSync } from "node:fs";
import { construirMalla } from "../packages/server/src/colision-mundo.ts";
import { setMesh, BTN_RUN, BTN_IMPULSO } from "../packages/sim/src/index.ts";

test("sim 11 (stuck): 150 random walkers over the QA world (blocks and mesh), thrown anywhere, are never inside a solid after a step", async () => {
  const T = new URL("../plantillas/qa-range/", import.meta.url).pathname;
  const estado = new Map<string, Record<string, unknown>>();
  for (const l of readFileSync(`${T}datos/objetos.jsonl`, "utf8").split("\n")) {
    if (!l.trim()) continue;
    const r = JSON.parse(l);
    if (r.op === "s" && r.value && typeof r.value === "object" && !Array.isArray(r.value) && "modelo" in r.value) estado.set(`objetos:${r.key}`, r.value);
    if (r.op === "sd") estado.delete(`objetos:${r.key}`);
  }
  const valores = [...estado];
  const leerActivo = (h: string, ext: string) => { const p = `${T}datos/activos/${h}.${ext}`; return existsSync(p) ? new Uint8Array(readFileSync(p)) : null; };
  const malla = await construirMalla(leerActivo)(valores);
  const s = createSim(256, 7);
  const cajas = solidsFrom(valores);
  setSolids(s, cajas); setMesh(s, malla, 0);
  let seed = 12345;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < cajas.length; i += 6) { x0 = Math.min(x0, cajas[i]); z0 = Math.min(z0, cajas[i + 2]); x1 = Math.max(x1, cajas[i + 3]); z1 = Math.max(z1, cajas[i + 5]); }
  const ids: number[] = [];
  for (let i = 0; i < 150; i++) {
    const e = spawnAvatar(s, i, null); ids.push(e);
    setBody(s, e, { ...getBody(s, e), x: x0 - fx(8) + Math.floor(rnd() * (x1 - x0 + fx(16))), z: z0 - fx(8) + Math.floor(rnd() * (z1 - z0 + fx(16))), y: fx(rnd() * 5), vy: 0 });
  }
  const rumbo = new Map<number, { mx: number; mz: number; hasta: number }>();
  let dentro = 0;
  for (let t = 0; t < 500; t++) {
    const inp = new Int32Array(ids.length * INPUT_STRIDE);
    ids.forEach((e, k) => {
      let r = rumbo.get(e);
      if (!r || t >= r.hasta) { const a = rnd() * Math.PI * 2, m = rnd() < 0.2 ? 0 : 127; r = { mx: Math.round(Math.cos(a) * m), mz: Math.round(Math.sin(a) * m), hasta: t + 10 + Math.floor(rnd() * 30) }; rumbo.set(e, r); }
      inp[k * 4] = e; inp[k * 4 + 1] = r.mx; inp[k * 4 + 2] = r.mz; inp[k * 4 + 3] = (rnd() < 0.06 ? BTN_JUMP : 0) | (rnd() < 0.5 ? BTN_RUN : 0) | (rnd() < 0.03 ? BTN_IMPULSO : 0);
    });
    step(s, inp);
    for (const e of ids) if (dentroDeSolido(s, e)) dentro++;
  }
  assert.equal(dentro, 0, "no body is inside a solid at the end of any step");
});

// The pinned fingerprints of sim 11. The reference run of the engine (test/engine.test.ts, 7e630965) does not move: climbing is off unless
// the world switches it on, and a step with nothing flagged takes the same branches as before. This is the format change: a world that
// DOES flag a face now ends a scripted run at a different state than the same inputs against a plain wall.
test("sim 11: the same scripted run ends at a pinned fingerprint with climbing on, and at another with it off (a wall)", () => {
  const guion = [[127, 0, 0], [127, 0, 0], [0, 0, BTN_TREPAR], [-127, 0, BTN_TREPAR], [127, 0, BTN_JUMP], [127, 0, 0]] as const;
  const huella = (on: boolean) => {
    const { s, e } = mundo(BLOQUE, on);
    for (let t = 0; t < 300; t++) { const [mx, mz, bt] = guion[t % guion.length]; step(s, entrada(e, mx, mz, bt)); }
    return stateHash(s).toString(16);
  };
  assert.equal(huella(true), "e49bb259", "climbing on: the fingerprint of this run since the edge is pulled over tick by tick (sim 14; it was 490e1da7)");
  assert.equal(huella(false), "ab8fe80a", "climbing off: the wall stays a wall");
});
