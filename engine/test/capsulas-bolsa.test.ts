// capsulas (CAP2), the page's shared pieces: the kinds and their action ids, what the Bag's «Capsules» tab lists, what the page plugs in, the bar's entries
// (an action per kind, available only while the box offers it) and the box controller reading several capsules out. No DOM: the drawing is in
// capsulas-pagina.test.ts and the browser leg.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ClientRuntime } from "../packages/feature/src/index.ts";
import type { Msg } from "../packages/feature/src/index.ts";
import { TIPOS, accionDe, tipoDeAccion } from "../features/capsulas/tipos.ts";
import { crearPagina } from "../features/capsulas/pagina.ts";
import type { Enlace } from "../features/capsulas/pagina.ts";
import { crearCaja } from "../features/capsulas/caja.ts";
import parte from "../features/capsulas/client.ts";
import { capsulasPagina } from "../features/capsulas/pagina.ts";
import { entradaValida, entradaDe } from "../features/inventario/barra.ts";
import { filasCapsulas, lineaFila } from "../apps/plaza/capsulas-bolsa.ts";

const enlaceFalso = (o: { tipos?: string[]; afuera?: { id: string; tipo: string }[]; max?: number } = {}) => {
  const pedidos: string[] = [], oyentes = new Set<() => void>();
  const e: Enlace = {
    tipos: () => o.tipos ?? [...TIPOS], afuera: () => o.afuera ?? [], max: () => o.max ?? 1,
    lanzar: (t) => { pedidos.push(`lanzar:${t}`); return { ok: true }; }, recogerTodas: () => { pedidos.push("todas"); return { ok: true }; },
    describir: (t) => ({ nombre: `N-${t}`, color: "#123456" }), alCambiar: (fn) => { oyentes.add(fn); return () => { oyentes.delete(fn); }; },
  };
  return { e, pedidos, cambiar: () => { for (const f of [...oyentes]) f(); }, oyentes };
};

test("capsulas (CAP2): every kind has a bar action whose id is a valid bar entry and maps back to the kind", () => {
  for (const t of TIPOS) {
    assert.ok(accionDe(t).length <= 20, "the bar keeps ids of at most 20 characters");
    assert.equal(entradaValida(entradaDe({ tipo: "accion", id: accionDe(t) })), true);
    assert.equal(tipoDeAccion(accionDe(t)), t);
  }
  assert.equal(tipoDeAccion("capsula-nada"), null);
  assert.equal(tipoDeAccion("bailar"), null);
});

test("capsulas (CAP2): the Bag tab lists a row per kind the box offers, with how many of that kind are out; nothing when the box is off", () => {
  const f = enlaceFalso({ tipos: ["estanque", "diana"], afuera: [{ id: "cap-1", tipo: "diana" }, { id: "cap-1-1", tipo: "diana" }], max: 3 }).e;
  assert.deepEqual(filasCapsulas(f), [
    { tipo: "estanque", accion: "capsula-estanque", nombre: "N-estanque", color: "#123456", fuera: 0 },
    { tipo: "diana", accion: "capsula-diana", nombre: "N-diana", color: "#123456", fuera: 2 },
  ]);
  assert.match(lineaFila({ fuera: 2 }, 3), /2 (out|fuera)/);
  assert.match(lineaFila({ fuera: 0 }, 3), /3/);
  const p = crearPagina();
  assert.deepEqual([p.tipos(), p.afuera(), p.max()], [[], [], 1], "unplugged: empty, no tab");
  assert.deepEqual(filasCapsulas(p), []);
  assert.equal(p.lanzar("estanque").ok, false); assert.equal(p.recogerTodas().ok, false);
});

test("capsulas (CAP2): plugging in forwards, tells the listeners, and unplugging forgets the box", () => {
  const p = crearPagina(), F = enlaceFalso({ tipos: ["diana"] });
  let avisos = 0; const quitar = p.alCambiar(() => { avisos++; });
  p.enlazar(F.e); assert.equal(avisos, 1); assert.deepEqual([...p.tipos()], ["diana"]);
  F.cambiar(); assert.equal(avisos, 2, "a change of the box reaches the listeners");
  assert.deepEqual(p.lanzar("diana"), { ok: true }); assert.deepEqual(p.recogerTodas(), { ok: true });
  assert.deepEqual(F.pedidos, ["lanzar:diana", "todas"]);
  p.enlazar(null); assert.equal(avisos, 3); assert.deepEqual([...p.tipos()], []); assert.equal(F.oyentes.size, 0, "the old link was let go");
  quitar(); p.enlazar(F.e); assert.equal(avisos, 3, "a listener that left hears nothing more");
});

test("capsulas (CAP2): the bar's entries — one action per kind, unavailable until the box offers the kind, and a press throws it", () => {
  const rt = new ClientRuntime([parte], { send() {}, self: () => 0 });
  assert.deepEqual(rt.warnings.filter((w) => /capsulas/.test(w) && !/servidor no tiene/.test(w)), [], "the stub declaration is accepted");
  const acts = rt.actions().filter((a) => a.feature === "capsulas");
  assert.deepEqual(acts.map((a) => a.id), TIPOS.map(accionDe));
  for (const a of acts) { assert.ok(a.label && (a.description ?? "").length <= 70, a.id); assert.equal(a.disponible?.(), false, "off: not possible"); }
  const F = enlaceFalso({ tipos: ["diana"] }); capsulasPagina.enlazar(F.e);
  try {
    assert.deepEqual(acts.map((a) => a.disponible?.()), [false, true, false], "only what the box offers");
    acts.find((a) => a.id === "capsula-diana")!.run();
    assert.deepEqual(F.pedidos, ["lanzar:diana"]);
  } finally { capsulasPagina.enlazar(null); }
});

test("capsulas (CAP2): the box controller reads every capsule out, how many are allowed, and asks the server to pick them all up", () => {
  const enviados: { f: string; i: string; m: Msg }[] = []; let tap: (f: string, e: string, m: Msg) => void = () => {};
  const rt = { tap: (fn: typeof tap) => { tap = fn; }, send: (f: string, i: string, m: Msg) => { enviados.push({ f, i, m }); return { ok: true as const }; }, stateOf: () => new Map<string, Msg>() };
  const c = crearCaja(rt);
  tap("capsulas", "caja", { tipos: "estanque,diana", fuera: "diana", id: "cap-1-1", afuera: "cap-1:estanque,cap-1-1:diana", max: 3 });
  assert.deepEqual(c.afuera(), [{ id: "cap-1", tipo: "estanque" }, { id: "cap-1-1", tipo: "diana" }]);
  assert.deepEqual([c.max(), c.fuera()?.tipo], [3, "diana"]);
  tap("capsulas", "caja", { tipos: "estanque", fuera: "estanque", id: "cap-1" }); // an older server: only the last one, no `max`
  assert.deepEqual([c.afuera(), c.max()], [[{ id: "cap-1", tipo: "estanque" }], 1]);
  tap("capsulas", "caja", { tipos: "estanque", fuera: "", id: "", afuera: "" });
  assert.deepEqual(c.afuera(), []);
  c.recogerTodas(); assert.deepEqual(enviados.at(-1), { f: "capsulas", i: "recogerTodas", m: {} });
});
