// The rule that decides where the «E · …» prompt hangs (apps/plaza/interactuar-sitio.ts): pure, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { sitioAviso, sitioPildora, colocar, puntoDeAviso, GAP_PROMPT, GAP_PILDORA, MARGEN, ALTURA_PERSONA, type Caja } from "../apps/plaza/interactuar-sitio.ts";

const ventana = { w: 1440, h: 816 }, aviso = { w: 128, h: 36 }, pildora = { w: 212, h: 36 };
const solapan = (a: Caja, b: Caja): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("over a thing: centred on its point, a gap above it", () => {
  const s = sitioAviso({ ancla: { x: 700, y: 400 }, aviso, ventana, ocupado: [] });
  assert.equal(s.modo, "cosa");
  assert.deepEqual((s as { aviso: unknown }).aviso, { x: 700 - 64, y: 400 - GAP_PROMPT - 36 });
});

test("the same person has the pill: the prompt goes above it, with the gap, and they never overlap", () => {
  const cabeza = { x: 900, y: 380 };
  const s = sitioAviso({ ancla: cabeza, aviso, pildora: { ...pildora, ancla: cabeza }, ventana, ocupado: [] });
  assert.equal(s.modo, "cosa");
  if (!s.pildora) throw new Error("no pill placed"); // `assert.equal` already narrowed `s` to the placed variant
  const a: Caja = { ...s.aviso, ...aviso }, p: Caja = { ...s.pildora, ...pildora };
  assert.equal(solapan(a, p), false);
  assert.equal(p.y - (a.y + a.h), GAP_PILDORA);
  assert.equal(a.x + a.w / 2, p.x + p.w / 2, "both centred on the same head");
  assert.ok(p.y + p.h <= cabeza.y, "the pill is over the head, not over the body");
});

test("another person's pill is placed on its own head, apart from the prompt", () => {
  const s = sitioAviso({ ancla: { x: 300, y: 400 }, aviso, pildora: { ...pildora, ancla: { x: 1000, y: 300 } }, ventana, ocupado: [] });
  if (s.modo === "barra" || !s.pildora) throw new Error("no pill placed");
  assert.equal(solapan({ ...s.aviso, ...aviso }, { ...s.pildora, ...pildora }), false);
  assert.equal(s.pildora.x, 1000 - 106);
});

test("against the edge of the window: kept inside, marked as moved", () => {
  const izq = sitioAviso({ ancla: { x: 10, y: 400 }, aviso, ventana, ocupado: [] });
  assert.equal(izq.modo, "arrimado");
  assert.equal((izq as { aviso: { x: number } }).aviso.x, MARGEN);
  const arriba = sitioAviso({ ancla: { x: 700, y: 5 }, aviso, ventana, ocupado: [] });
  assert.equal((arriba as { aviso: { y: number } }).aviso.y, MARGEN);
  const dcha = sitioAviso({ ancla: { x: 1439, y: 400 }, aviso, ventana, ocupado: [] });
  assert.equal((dcha as { aviso: { x: number } }).aviso.x, ventana.w - MARGEN - aviso.w);
});

test("under another piece: moves to the nearest free gap and covers nothing", () => {
  const ficha: Caja = { x: 600, y: 330, w: 240, h: 90 }; // sits exactly where the prompt wants to be
  const s = sitioAviso({ ancla: { x: 700, y: 400 }, aviso, ventana, ocupado: [ficha] });
  assert.equal(s.modo, "arrimado");
  const a: Caja = { ...(s as { aviso: { x: number; y: number } }).aviso, ...aviso };
  assert.equal(solapan(a, ficha), false);
  assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= ventana.w && a.y + a.h <= ventana.h);
});

test("no free gap at all: still inside the window, where it covers least", () => {
  const todo: Caja = { x: 0, y: 0, w: ventana.w, h: ventana.h };
  const p = colocar({ x: 700, y: 300 }, aviso, ventana, [todo]);
  assert.ok(p.x >= MARGEN && p.y >= MARGEN && p.x + aviso.w <= ventana.w - MARGEN && p.y + aviso.h <= ventana.h - MARGEN);
});

test("no known place (a seat, a file hole, behind the camera): it stays above the bar", () => {
  assert.deepEqual(sitioAviso({ ancla: null, aviso, ventana, ocupado: [] }), { modo: "barra" });
  assert.equal(puntoDeAviso({}, 0, null), null);
  assert.equal(puntoDeAviso({ at: { x: 1, z: 2 }, role: "objeto" }, 0, null), null, "a thing whose size is not known has no top yet");
});

test("the world point: over a person's head, over the top of a thing", () => {
  assert.deepEqual(puntoDeAviso({ at: { x: 3, z: 4, y: 1 }, role: "persona" }, 0, null), { x: 3, y: 1 + ALTURA_PERSONA, z: 4 });
  assert.deepEqual(puntoDeAviso({ at: { x: 3, z: 4 }, role: "persona" }, 2, null), { x: 3, y: 2 + ALTURA_PERSONA, z: 4 });
  assert.deepEqual(puntoDeAviso({ at: { x: 3, z: 4 } }, 0, { x: 3, y: 1, z: 4, r: 0.3 }), { x: 3, y: 1.3, z: 4 });
});

test("the pill alone stays on its head and inside the window", () => {
  assert.deepEqual(sitioPildora({ ...pildora, ancla: { x: 500, y: 300 } }, ventana, []), { x: 500 - 106, y: 300 - 4 - 36 });
  const borde = sitioPildora({ ...pildora, ancla: { x: 1430, y: 300 } }, ventana, []);
  assert.equal(borde.x, ventana.w - MARGEN - pildora.w);
});

test("the same input always gives the same place (no jitter)", () => {
  const e = { ancla: { x: 512.4, y: 301.7 }, aviso, ventana, ocupado: [{ x: 0, y: 700, w: 1440, h: 116 }] };
  assert.deepEqual(sitioAviso(e), sitioAviso(e));
});
