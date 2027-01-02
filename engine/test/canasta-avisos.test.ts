// canasta — every number the hoop sends fits its declared cap, whatever a legal game produces.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canasta as decl, FUERZA_IDEAL, LIMPIA, OLEADA_S } from "../features/canasta/feature.ts";
import { crearCanasta } from "../features/canasta/server.ts";
import { crearCliente } from "../features/canasta/client.ts";
import { fx } from "../packages/core/src/index.ts";
import type { FeatureStorage, Msg } from "../packages/feature/src/index.ts";
import { Instance } from "../packages/instance/src/index.ts";
import { ClientSession } from "../packages/client/src/index.ts";
import { signer } from "../packages/server/src/secret.ts";

const SITIO = { id: "canasta", nombre: "Canasta", x: 10, z: 0, y: 0, radio: 4.5, remoto: true };
/** The most throws a wave admits: the burst, then the paced rate for as long as it lasts. */
const MAXIMO = decl.intents!.lanzar.rate!.burst + decl.intents!.lanzar.rate!.perSecond * OLEADA_S;

function mundo(storage?: FeatureStorage, token: string | null = null) {
  const inst = new Instance({ seed: 1, capacity: 16, k: 50, snapshotEvery: 2, features: [crearCanasta({ sitios: [SITIO] })], log: () => {}, identitySign: signer("una-clave-de-prueba-larga"), storage });
  const eventos: { event: string; msg: Record<string, unknown> }[] = [];
  const t = inst.join(0), cli = crearCliente();
  const s = new ClientSession(t, { identity: { load: () => token, save: (v: string) => { token = v; } }, features: cli.parts });
  s.features.tap((feature, event, msg) => { if (feature === "canasta") eventos.push({ event, msg }); });
  const pump = (ticks = 1) => { for (let i = 0; i < ticks; i++) { t.flush(); inst.tick(); t.flush(); } };
  const evs = (ev: string) => eventos.filter((x) => x.event === ev).map((x) => x.msg);
  pump(2);
  inst.sim.tf.cols.x[s.entity] = fx(8); inst.sim.tf.cols.z[s.entity] = fx(0);
  pump(4);
  return { cli, pump, evs, token: () => token };
}
const cuenta = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

test("25 throws bring 25 `tiro` events, each with its number", () => {
  const W = mundo();
  W.cli.canasta.jugar("canasta"); W.pump(2);
  for (let i = 0; i < 25; i++) { W.cli.canasta.lanzar(FUERZA_IDEAL); W.pump(5); }
  assert.deepEqual(W.evs("tiro").map((t) => t.numero), cuenta(25));
});

test("a wave thrown at the full rate delivers every `tiro` and its `fin`", () => {
  const W = mundo();
  W.cli.canasta.jugar("canasta"); W.pump(1);
  for (let i = 0; i < OLEADA_S * 20 + 20 && W.evs("fin").length === 0; i++) { W.cli.canasta.lanzar(FUERZA_IDEAL); W.pump(1); }
  const fin = W.evs("fin")[0];
  assert.ok(fin, "`fin` arrives");
  const primera = W.evs("tiro").slice(0, Number(fin.tiros));
  assert.ok(Number(fin.tiros) > 100 && Number(fin.tiros) <= MAXIMO, `tiros = ${fin.tiros}`);
  assert.deepEqual(primera.map((t) => t.numero), cuenta(Number(fin.tiros)));
  assert.equal(fin.puntos, primera.reduce((a, t) => a + Number(t.puntos), 0));
});

test("the caps of `tiro`, `fin` and `marcador` cover the most a legal wave makes", () => {
  const max = (ev: string, campo: string): number => (decl.events![ev].fields![campo] as { max: number }).max;
  assert.ok(max("tiro", "numero") >= MAXIMO && max("fin", "tiros") >= MAXIMO);
  for (const [ev, campo] of [["tiro", "oleada"], ["fin", "puntos"], ["marcador", "mejorOleada"], ["marcador", "record"]]) assert.ok(max(ev, campo) >= MAXIMO * LIMPIA, `${ev}.${campo}`);
});

test("a scoreboard that reached its caps stays there and keeps arriving", () => {
  const escrito: { key: string; value: unknown }[] = [];
  const antes = mundo({ load: () => null, record: (_f, _v, op) => { if (op.op === "k") escrito.push(op); } });
  antes.cli.canasta.lanzar(FUERZA_IDEAL); antes.pump(2);
  const max = (campo: string): number => (decl.events!.marcador.fields![campo] as { max: number }).max;
  const lleno: Msg = { tiros: max("tiros"), puntos: max("puntos"), mejorOleada: max("mejorOleada"), record: max("record") };
  const W = mundo({ load: () => ({ version: 1, state: [], store: [[escrito[0].key, lleno]] }), record: () => {} }, antes.token());
  W.cli.canasta.jugar("canasta"); W.pump(2);
  for (let i = 0; i < 3; i++) { W.cli.canasta.lanzar(FUERZA_IDEAL); W.pump(5); }
  const antesDeSalir = W.evs("marcador").length;
  W.cli.canasta.salir(); W.pump(2);
  assert.equal(W.evs("marcador").length, antesDeSalir + 1);
  assert.deepEqual(W.evs("marcador").at(-1), lleno);
});
