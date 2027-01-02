// M22b-2 part 1: the two-finger reading — grace radius, the dominant mode, limits, no NaN (apps/plaza/gesto-dos-dedos.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerDosDedos, aplicarDosDedos, GRACIA_PX, Y_MAX, Y_MIN } from "../apps/plaza/gesto-dos-dedos.ts";
import { LIMITES } from "../features/objetos/feature.ts";

const ini = { a: { x: 100, y: 200 }, b: { x: 200, y: 200 } }; // 100 px apart

test("grace radius: nothing is read until a reading leaves 12 px", () => {
  const casi = leerDosDedos(ini, { a: { x: 100, y: 200 - (GRACIA_PX - 1) }, b: { x: 200, y: 200 - (GRACIA_PX - 1) } }, null)!;
  assert.equal(casi.modo, null);
  assert.deepEqual([casi.giro, casi.factor, casi.subida], [0, 1, 0]);
  const fuera = leerDosDedos(ini, { a: { x: 100, y: 200 - GRACIA_PX - 1 }, b: { x: 200, y: 200 - GRACIA_PX - 1 } }, null)!;
  assert.equal(fuera.modo, "subida");
});

test("dominant mode: turn, pinch or lift — whichever travels farthest first", () => {
  const giro = leerDosDedos(ini, { a: { x: 100, y: 200 }, b: { x: 100, y: 300 } }, null)!; // b swings a quarter turn clockwise
  assert.equal(giro.modo, "giro");
  assert.ok(Math.abs(giro.giro - 90) < 1e-9 && giro.factor === 1 && giro.subida === 0, JSON.stringify(giro));
  const pinza = leerDosDedos(ini, { a: { x: 100, y: 200 }, b: { x: 250, y: 200 } }, null)!;
  assert.equal(pinza.modo, "pinza");
  assert.ok(Math.abs(pinza.factor - 1.5) < 1e-9 && pinza.giro === 0 && pinza.subida === 0);
  const sube = leerDosDedos(ini, { a: { x: 100, y: 100 }, b: { x: 200, y: 100 } }, null)!;
  assert.equal(sube.modo, "subida");
  assert.ok(Math.abs(sube.subida - 1) < 1e-9, "100 px up = 1 m");
  const baja = leerDosDedos(ini, { a: { x: 100, y: 250 }, b: { x: 200, y: 250 } }, null)!;
  assert.ok(baja.subida < 0);
});

test("once chosen the mode stays: the other readings are ignored", () => {
  const mezcla = { a: { x: 100, y: 150 }, b: { x: 260, y: 150 } }; // spreads AND slides up
  const comoPinza = leerDosDedos(ini, mezcla, "pinza")!;
  assert.ok(Math.abs(comoPinza.factor - 1.6) < 1e-9 && comoPinza.subida === 0 && comoPinza.giro === 0);
  const comoSubida = leerDosDedos(ini, mezcla, "subida")!;
  assert.ok(Math.abs(comoSubida.subida - 0.5) < 1e-9 && comoSubida.factor === 1);
});

test("fingers that start too close, or a zero distance, never give NaN", () => {
  assert.equal(leerDosDedos({ a: { x: 5, y: 5 }, b: { x: 5, y: 5 } }, ini, null), null);
  const cero = leerDosDedos(ini, { a: { x: 100, y: 200 }, b: { x: 100, y: 200 } }, "pinza")!;
  assert.ok(Number.isFinite(cero.factor) && cero.factor > 0);
  const cruza = leerDosDedos({ a: { x: 0, y: 0 }, b: { x: -100, y: 1 } }, { a: { x: 0, y: 0 }, b: { x: -100, y: -1 } }, "giro")!;
  assert.ok(Math.abs(cruza.giro) < 2, "crossing ±180° wraps to a small turn");
  assert.equal(leerDosDedos(ini, { a: { x: NaN, y: 0 }, b: { x: 1, y: 1 } }, null), null);
});

test("aplicarDosDedos: clockwise lowers the yaw; scale and height stay within the server's limits", () => {
  const antes = { ry: 20, y: 1, sx: 1, sy: 2, sz: 0.5 };
  assert.deepEqual(aplicarDosDedos(antes, { modo: "giro", giro: 30, factor: 1, subida: 0 }), { ry: -10, y: 1, sx: 1, sy: 2, sz: 0.5 });
  assert.deepEqual(aplicarDosDedos(antes, { modo: "pinza", giro: 0, factor: 1.5, subida: 0 }), { ry: 20, y: 1, sx: 1.5, sy: 3, sz: 0.75 });
  assert.equal(aplicarDosDedos(antes, { modo: "pinza", giro: 0, factor: 1000, subida: 0 }).sx, LIMITES.escala[1]);
  assert.equal(aplicarDosDedos(antes, { modo: "pinza", giro: 0, factor: 0.0001, subida: 0 }).sz, LIMITES.escala[0]);
  assert.equal(aplicarDosDedos(antes, { modo: "subida", giro: 0, factor: 1, subida: 2.5 }).y, 3.5);
  assert.equal(aplicarDosDedos(antes, { modo: "subida", giro: 0, factor: 1, subida: 9999 }).y, LIMITES.y[1]);
  assert.equal(aplicarDosDedos(antes, { modo: "subida", giro: 0, factor: 1, subida: -9999 }).y, LIMITES.y[0]);
  assert.equal(Y_MAX, LIMITES.y[1]); assert.equal(Y_MIN, LIMITES.y[0]);
});
