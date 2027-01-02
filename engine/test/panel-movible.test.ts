// panel-movible — the headset drag lives in its own piece; the entry bubble's geometry file still re-exports it (same objects).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as pieza from "../packages/render/src/panel-movible.ts";
import * as geom from "../packages/render/src/condiciones-vr-geom.ts";

test("the old import path re-exports the very same drag", () => {
  assert.equal(geom.ARRASTRE, pieza.ARRASTRE);
  assert.equal(geom.arrastreInicio, pieza.arrastreInicio);
  assert.equal(geom.arrastrePaso, pieza.arrastrePaso);
  assert.equal(geom.limitarPanel, pieza.limitarPanel);
});

test("the drag piece alone: take on trigger-down over the handle, follow, let go", () => {
  const ojo = { x: 0, y: 1.6, z: 0 }, panel = { x: 0, y: 1.5, z: -1.2 };
  const mano = (o: Partial<pieza.EntradaMano>): pieza.EntradaMano => ({ lado: "der", gatillo: false, apuntaBarra: false, rayo: { origen: { x: 0, y: 1.2, z: 0 }, dir: { x: 0, y: 0, z: -1 } }, ...o });
  const coge = pieza.arrastrePaso(pieza.arrastreInicio(), [mano({ gatillo: true, apuntaBarra: true })], panel, ojo);
  assert.equal(coge.evento, "coge");
  const sigue = pieza.arrastrePaso(coge.estado, [mano({ gatillo: true })], panel, ojo);
  assert.ok(sigue.pos);
  assert.equal(pieza.arrastrePaso(sigue.estado, [mano({ gatillo: false })], panel, ojo).evento, "suelta");
});

// ── C2: one drag manager for every panel that declares a handle ──
type P = { nombre: string; pos: pieza.V3; asa: pieza.Asa; agarrado: boolean; puestas: number };
const nuevoPanel = (nombre: string, pos: pieza.V3, fila = 1): P => {
  const p: P = { nombre, pos: { ...pos }, agarrado: false, puestas: 0, asa: null as never };
  p.asa = { fila, pos: () => ({ ...p.pos }), poner: (q) => { p.pos = { ...q }; p.puestas++; }, agarra: (si) => { p.agarrado = si; } };
  return p;
};
const OJO = { x: 0, y: 1.6, z: 0 };
const rayoA = (dir: pieza.V3) => ({ origen: { x: 0.2, y: 1.2, z: 0 }, dir });
const manoG = (o: Partial<pieza.ManoGestor<P>>): pieza.ManoGestor<P> => ({ lado: "der", gatillo: false, rayo: rayoA({ x: 0, y: 0, z: -1 }), apunta: null, ...o });
const lista = (...ps: P[]) => ps.map((p) => ({ clave: p, asa: p.asa }));

test("two panels with a handle: one is taken at a time and the other does not move", () => {
  const A = nuevoPanel("A", { x: -0.6, y: 1.5, z: -1.2 }), B = nuevoPanel("B", { x: 0.6, y: 1.5, z: -1.2 });
  const g = pieza.crearGestorArrastre<P>();
  const ps = lista(A, B);
  assert.equal(g.paso(ps, [manoG({})], OJO), null);
  // trigger goes down on A's handle: A is taken, nothing moves yet
  assert.equal(g.paso(ps, [manoG({ gatillo: true, apunta: { panel: A, fila: 1 } })], OJO), A);
  assert.equal(A.agarrado, true); assert.equal(B.agarrado, false);
  // the hand sweeps over to B's handle with the trigger held: A follows, B stays put and is not taken
  const antesB = { ...B.pos };
  const r = g.paso(ps, [manoG({ gatillo: true, rayo: rayoA({ x: 0.3, y: 0, z: -1 }), apunta: { panel: B, fila: 1 } })], OJO);
  assert.equal(r, A); assert.equal(B.agarrado, false); assert.equal(B.puestas, 0); assert.deepEqual(B.pos, antesB);
  assert.ok(A.puestas >= 1);
  // the other hand pulls its trigger on B's handle while A is held: still nothing for B
  const dosManos = [manoG({ gatillo: true, apunta: null }), manoG({ lado: "izq", gatillo: true, apunta: { panel: B, fila: 1 } })];
  assert.equal(g.paso(ps, dosManos, OJO), A); assert.equal(B.puestas, 0); assert.equal(B.agarrado, false);
  // let go: A ends facing the head, is released; then B can be taken
  const puestasA = A.puestas;
  assert.equal(g.paso(ps, [manoG({}), manoG({ lado: "izq" })], OJO), null);
  assert.equal(A.agarrado, false); assert.equal(A.puestas, puestasA + 1); assert.equal(g.activo, null);
  assert.equal(g.paso(ps, [manoG({ gatillo: true, apunta: { panel: B, fila: 1 } })], OJO), B);
  assert.equal(B.agarrado, true); assert.equal(A.agarrado, false);
});

test("rows of different panels do not mix: the same row number on another panel takes nothing", () => {
  const A = nuevoPanel("A", { x: -0.6, y: 1.5, z: -1.2 }, 5), B = nuevoPanel("B", { x: 0.6, y: 1.5, z: -1.2 }, 5), C = { nombre: "C" } as unknown as P;
  const g = pieza.crearGestorArrastre<P>();
  // ray on panel C (a panel with no handle) row 5: the number matches both handles' row, but not the panel
  assert.equal(g.paso(lista(A, B), [manoG({ gatillo: true, apunta: { panel: C, fila: 5 } })], OJO), null);
  assert.equal(A.agarrado || B.agarrado, false);
  // the right row on the wrong panel (A's handle is row 5; B is pointed at row 4): nothing
  assert.equal(g.paso(lista(A, B), [manoG({ gatillo: false })], OJO), null);
  assert.equal(g.paso(lista(A, B), [manoG({ gatillo: true, apunta: { panel: B, fila: 4 } })], OJO), null);
  // a trigger held while sliding onto a handle takes nothing (it must go DOWN on it)
  assert.equal(g.paso(lista(A, B), [manoG({ gatillo: true, apunta: { panel: B, fila: 5 } })], OJO), null);
  assert.equal(g.paso(lista(A, B), [manoG({ gatillo: false })], OJO), null);
  assert.equal(g.paso(lista(A, B), [manoG({ gatillo: true, apunta: { panel: B, fila: 5 } })], OJO), B);
});

test("the held panel closing lets the drag go without touching the others; reiniciar forgets", () => {
  const A = nuevoPanel("A", { x: -0.6, y: 1.5, z: -1.2 }), B = nuevoPanel("B", { x: 0.6, y: 1.5, z: -1.2 });
  const g = pieza.crearGestorArrastre<P>();
  g.paso(lista(A, B), [manoG({ gatillo: true, apunta: { panel: A, fila: 1 } })], OJO);
  assert.equal(g.activo, A);
  assert.equal(g.paso(lista(B), [manoG({ gatillo: true })], OJO), null); // A is gone
  assert.equal(g.activo, null); assert.equal(B.puestas, 0);
  g.paso(lista(A, B), [manoG({ gatillo: false })], OJO);
  g.paso(lista(A, B), [manoG({ gatillo: true, apunta: { panel: A, fila: 1 } })], OJO);
  g.reiniciar(); assert.equal(g.activo, null);
});

test("a held panel stays inside the ring around the head (the same limits as before)", () => {
  const A = nuevoPanel("A", { x: 0, y: 1.5, z: -1.2 });
  const g = pieza.crearGestorArrastre<P>();
  g.paso(lista(A), [manoG({ gatillo: true, apunta: { panel: A, fila: 1 } })], OJO);
  g.paso(lista(A), [manoG({ gatillo: true, rayo: rayoA({ x: 0, y: 0.5, z: -1 }) })], OJO); // pointing far and up
  const d = Math.hypot(A.pos.x - OJO.x, A.pos.z - OJO.z);
  assert.ok(d <= pieza.ARRASTRE.maxM + 1e-9 && d >= pieza.ARRASTRE.minM - 1e-9);
  assert.ok(A.pos.y <= OJO.y + pieza.ARRASTRE.altoM + 1e-9);
});
