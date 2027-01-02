// A03-M5: the network bench (tools/red-banco.ts): the real Instance and ClientSession on a virtual clock. The thresholds of the known
// faults are TODAY'S measurement, not the goal: whoever fixes the input backlog or the voice to a stuck socket tightens them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { banco, correr, leerGuion } from "../tools/red-banco.ts";

const sinTiempos = (r: ReturnType<typeof banco>): string => { const { tiempos: _t, ...resto } = r; return JSON.stringify(resto); };
const uno = banco();

test("the whole battery runs in under 5 s", () => {
  assert.ok(uno.tiempos.totalMs < 5000, `${uno.tiempos.totalMs} ms`);
});

test("two runs give the same bytes, timings aside", () => {
  assert.equal(sinTiempos(banco()), sinTiempos(uno));
});

test("input backlog after a cut of 2, 4, 8 and 20 ticks: kept while walking (2, 4, 7 and 7, only the overflow thrown), 1 or less standing", () => {
  assert.deepEqual(uno.cortes.map((c) => c.ticks), [2, 4, 8, 20]);
  assert.deepEqual(uno.cortes.map((c) => c.cola.antes), [0, 0, 0, 0]);
  assert.deepEqual(uno.cortes.map((c) => c.cola.tras40), [2, 4, 7, 7]);
  assert.deepEqual(uno.cortes.map((c) => c.cola.final), [2, 4, 7, 7]);
  assert.deepEqual(uno.cortes.map((c) => c.cola.descartadas), [0, 0, 1, 13]);
  for (const ticks of [2, 4, 8, 20]) { // a pause: the same cuts with everyone standing
    const { cola } = correr({ ticks: 400, andar: false, cortes: [{ desde: 100, ticks, sentido: "subida" }] });
    assert.ok(cola.tras40! <= 1 && cola.final <= 1, `${ticks}: ${JSON.stringify(cola)}`);
  }
});

test("frozen image: none on a steady link, some with stalls of 300 ms every 3 s (today's measure; A03-M2 tightens it)", () => {
  const [estable, jitter, parones] = uno.imagen;
  assert.ok(estable.imagen.fotogramas > 500);
  assert.equal(estable.imagen.congeladosPct, 0);
  assert.ok(jitter.imagen.congeladosAndandoPct <= 1, JSON.stringify(jitter));
  assert.ok(parones.imagen.congeladosAndandoPct > 5 && parones.imagen.congeladosAndandoPct <= 9, JSON.stringify(parones));
  assert.ok(parones.imagen.saltoMaxM > estable.imagen.saltoMaxM);
});

test("a stuck socket: neither snapshots nor voice pile up behind it", () => {
  const a = uno.atascado;
  assert.equal(a.porTipo.instantaneas, 0);
  assert.ok(a.instantaneasSaltadas >= 45, JSON.stringify(a));
  assert.equal(a.porTipo.voz, 0, JSON.stringify(a));
  assert.equal(a.bytes, a.porTipo.instantaneas + a.porTipo.voz + a.porTipo.otros);
});

test("it measures the engine, not itself: the same socket not stuck gets its snapshots", () => {
  const libre = correr({ ticks: 100, andar: false });
  assert.equal(libre.atascado.instantaneasSaltadas, 0);
  assert.ok(libre.imagen.fotogramas > 0);
});

test("a script that is not one says what to fix", () => {
  for (const [malo, dice] of [[null, /object/], [{}, /ticks/], [{ ticks: 10, cortes: [{ desde: 1 }] }, /cortes\/0\/ticks/], [{ ticks: 10, jiter: 1 }, /jiter/], [{ ticks: 1e9 }, /ticks/]] as const) {
    const r = leerGuion(malo);
    assert.ok(!r.ok && dice.test(r.error), JSON.stringify([malo, r]));
  }
  assert.ok(leerGuion({ ticks: 10, cortes: [{ desde: 1, ticks: 2, sentido: "bajada" }] }).ok);
});
