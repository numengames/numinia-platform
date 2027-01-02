// LAN2: others see a thrown capsule fly its arc in the world; a thing you hold leaves the hand at the clip's release frame. The arithmetic of the arc
// (packages/render/src/lanzado-politica.ts) and the page's delay of the held throw (apps/plaza/lanzar.ts); the drawing is read in the browser leg.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { ALTO_MAX_M, ALTO_MIN_M, MAX_TIROS, VUELO_MAX_MS, VUELO_MIN_MS, altoDe, duracionDe, puntoDelArco, vale } from "../packages/render/src/lanzado-politica.ts";
import type { Tiro } from "../packages/render/src/lanzado-politica.ts";
import { SUELTA_MS, montarLanzar } from "../apps/plaza/lanzar.ts";
import { CARGA_MS } from "../apps/plaza/capsulas.ts";

const t: Tiro = { x0: 0, y0: 1.5, z0: 0, x1: 5, y1: 0.2, z1: 0 };

test("lanzado: the arc starts at the hand, ends at the landing spot and rises in between", () => {
  const o = { x: 0, y: 0, z: 0 };
  assert.deepEqual(puntoDelArco(t, 0, { ...o }), { x: 0, y: 1.5, z: 0 });
  const fin = puntoDelArco(t, 1, { ...o }); assert.ok(Math.abs(fin.x - 5) < 1e-9 && Math.abs(fin.y - 0.2) < 1e-9);
  const medio = puntoDelArco(t, 0.5, { ...o });
  assert.ok(medio.y > (1.5 + 0.2) / 2 + 0.5, "the middle is above the straight line");
  assert.equal(puntoDelArco(t, -3, { ...o }).x, 0); assert.equal(puntoDelArco(t, 9, { ...o }).x, 5); // clamped
});

test("lanzado: the height of the top and the duration stay inside their limits; odd flights are not drawn", () => {
  assert.equal(altoDe({ ...t, x1: 0.4 }), ALTO_MIN_M); assert.equal(altoDe({ ...t, x1: 500 }), ALTO_MAX_M);
  assert.equal(duracionDe(undefined), VUELO_MAX_MS); assert.equal(duracionDe(1), VUELO_MIN_MS); assert.equal(duracionDe(99999), VUELO_MAX_MS); assert.equal(duracionDe(400), 400);
  assert.equal(vale(t), true); assert.equal(vale({ ...t, x1: Number.NaN }), false); assert.equal(vale({ ...t, x1: 0.1, y1: 1.5 }), false);
  assert.ok(MAX_TIROS >= 1 && MAX_TIROS <= 4);
});

test("lanzado: the held throw leaves at the clip's release frame, the same instant the capsule does", () => {
  assert.equal(SUELTA_MS, CARGA_MS);
  mock.timers.enable({ apis: ["setTimeout"] });
  const g = globalThis as Record<string, unknown>, antes = { addEventListener: g.addEventListener, document: g.document };
  g.addEventListener = () => {}; g.document = { documentElement: { classList: { contains: () => false } } };
  try {
    const enviados: number[] = [], gestos: string[] = [];
    const cogibles = { mias: () => ["a"], lanzar: (f: number, _r?: unknown) => { enviados.push(f); return { ok: true }; }, apuntar: null, alCambiar: () => () => {} };
    montarLanzar({ cogibles, cam: { yaw: () => 0, modo: () => "juego", primeraPersona: () => false, estado: () => ({ pitch: 0 }) }, teclas: { es: () => false }, escribiendo: () => false, gesto: (id) => { gestos.push(id); } });
    const r = cogibles.lanzar(40, { x: 0, y: 0.3, z: -1 });
    assert.equal(r.ok, true); assert.deepEqual(gestos, ["lanzar"]); assert.deepEqual(enviados, [], "nothing is sent while the arm winds up");
    mock.timers.tick(SUELTA_MS - 1); assert.deepEqual(enviados, []);
    mock.timers.tick(1); assert.deepEqual(enviados, [40], "sent at the release frame");
    // without a move (no `gesto`) it goes at once, as before
    const e2: number[] = [], c2 = { mias: () => ["a"], lanzar: (f: number, _r?: unknown) => { e2.push(f); return { ok: true }; }, apuntar: null, alCambiar: () => () => {} };
    montarLanzar({ cogibles: c2, cam: { yaw: () => 0, modo: () => "juego", primeraPersona: () => false, estado: () => ({ pitch: 0 }) }, teclas: { es: () => false }, escribiendo: () => false });
    c2.lanzar(10, { x: 0, y: 0, z: -1 }); assert.deepEqual(e2, [10]);
  } finally { mock.timers.reset(); g.addEventListener = antes.addEventListener; g.document = antes.document; }
});
