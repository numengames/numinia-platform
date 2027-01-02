// t_7d7e85d0: flying back to walking with the right stick, and the head under the avatar's feet. Pure numbers, no headset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crearAterrizarVR, ATERRIZAR_ESPERA_S } from "../packages/render/src/vr-aterrizar.ts";
import { desvioDeCabeza, merece, RECENTRAR_MIN_M } from "../packages/render/src/vr-recentrar.ts";
import { MANDOS_VR, conflictos } from "../packages/render/src/vr-mandos-tabla.ts";

const DT = 0.05;
const frames = (a: ReturnType<typeof crearAterrizarVR>, s: number, volando: boolean, abajo: boolean, y: (i: number) => number): boolean[] =>
  Array.from({ length: Math.round(s / DT) }, (_, i) => a.paso(DT, volando, abajo, y(i)));

test("aterrizar: stick down on the floor asks to land once after 0.6 s, not before", () => {
  const a = crearAterrizarVR();
  const r = frames(a, 1.5, true, true, () => 0);
  const primero = r.indexOf(true);
  assert.ok(primero >= 0, "it asks");
  assert.equal(r.filter(Boolean).length, 1, "once per hold");
  assert.ok((primero + 1) * DT >= ATERRIZAR_ESPERA_S - 1e-9 && primero * DT < ATERRIZAR_ESPERA_S + 3 * DT, `at ${(primero + 1) * DT} s`);
});

test("aterrizar: still sinking is a descent, not a request; the push counts only from when the height rests", () => {
  const a = crearAterrizarVR();
  assert.equal(frames(a, 3, true, true, (i) => 20 - i * 0.2).some(Boolean), false, "descending 4 m/s for 3 s: nothing asked");
  assert.equal(frames(a, 1, true, true, () => 0).some(Boolean), true, "on the floor now: asked");
});

test("aterrizar: lifting the thumb re-arms it; not flying or no push asks nothing", () => {
  const a = crearAterrizarVR();
  assert.equal(frames(a, 1, true, true, () => 0).filter(Boolean).length, 1);
  frames(a, 0.2, true, false, () => 0);
  assert.equal(frames(a, 1, true, true, () => 0).filter(Boolean).length, 1, "a second hold asks again");
  assert.equal(frames(crearAterrizarVR(), 2, false, true, () => 0).some(Boolean), false, "not flying");
  assert.equal(frames(crearAterrizarVR(), 2, true, false, () => 0).some(Boolean), false, "no push");
  const b = crearAterrizarVR(); assert.equal(b.paso(Number.NaN, true, true, Number.NaN), false, "garbage in, nothing out");
});

test("recentrar: the gap is the floor distance from the head to the feet; small gaps are left alone, a request takes smaller ones", () => {
  const d = desvioDeCabeza(1.4, 2.0, 1.0, 1.7);
  assert.ok(Math.abs(d.m - 0.5) < 1e-9 && Math.abs(d.dx - 0.4) < 1e-9 && Math.abs(d.dz - 0.3) < 1e-9);
  assert.equal(merece(0.29, false), false); assert.equal(merece(RECENTRAR_MIN_M, false), true);
  assert.equal(merece(0.15, true), true); assert.equal(merece(0.05, true), false);
  assert.deepEqual(desvioDeCabeza(Number.NaN, 0, 0, 0), { dx: 0, dz: 0, m: 0 });
});

test("the table, the page and the menu carry the three controls", () => {
  for (const id of ["aterrizar", "controles", "recentrar"]) assert.ok(MANDOS_VR.some((m) => m.id === id), id);
  assert.deepEqual(conflictos(), []);
  const MAIN = readFileSync(new URL("../apps/plaza/main.ts", import.meta.url), "utf8");
  assert.match(MAIN, /aterrizarVR\.paso\(0\.05, true, v < 0, session\.selfPosition\(0\)\.y\)\) aterrizarDePagina\(\)/, "the page asks to land from the stick");
  assert.match(MAIN, /jetpack\.mia\(\)\) jetpack\.despegar\(false\); else vueloDePagina\.volar\(false\)/, "the same ask as the phone's Land");
  const VR = readFileSync(new URL("../packages/render/src/vr.ts", import.meta.url), "utf8");
  assert.match(VR, /recentrar\(false\); \/\/ t_7d7e85d0/, "the head starts over the avatar on entering");
  const MENU = readFileSync(new URL("../apps/plaza/xr-menu.ts", import.meta.url), "utf8");
  assert.match(MENU, /vr\.verMandos\(\)/); assert.match(MENU, /vr\.recentrar\(\)/);
});
