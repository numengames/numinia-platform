// The parts the instance is made of, each on its own with the context it declares.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim } from "../packages/sim/src/index.ts";
import { Voz } from "../packages/instance/src/voz.ts";
import { Terreno } from "../packages/instance/src/terreno.ts";
import { Bot } from "../packages/instance/src/bot.ts";
import { MAX_QUEUE } from "../packages/instance/src/opciones.ts";
import * as instancia from "../packages/instance/src/index.ts";

test("the instance module still hands out what moved to its own files", () => {
  assert.equal(instancia.Bot, Bot);
  assert.equal(instancia.MAX_QUEUE, MAX_QUEUE);
});

test("voice starts silent: nothing counted, nobody reading captions", () => {
  const voz = new Voz({ sim: createSim(4, 1), opts: { seed: 1, capacity: 4, k: 4, snapshotEvery: 2 }, conns: [], byEntity: [], llena: () => false });
  assert.equal(voz.vozLectores(0), 0);
  assert.deepEqual(Object.values(voz.vozStats), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(Object.values(voz.vozIAStats), [0, 0, 0, 0, 0]);
});

test("on a flat world the ground keeps the world's void, moves nobody and builds no mesh", () => {
  const minimo = { minimo: -5 };
  let preguntas = 0;
  const suelo = new Terreno({
    sim: createSim(4, 1), opts: { seed: 1, capacity: 4, k: 4, snapshotEvery: 2, suelo: minimo },
    features: () => { preguntas++; return { stateVersion: 1, allState: function* () {} }; },
    players: () => [], asentar: () => assert.fail("nobody to move"),
  });
  suelo.sincronizarTerreno();
  assert.equal(suelo.terreno, null);
  assert.equal(suelo.sueloEfectivo(), minimo);
  assert.equal(suelo.aparicionTerreno(), null);
  const antes = preguntas;
  suelo.mallaAlDia(); // without `construirMalla` it does not even look at the state
  assert.equal(preguntas, antes);
  assert.equal(suelo.mallasConstruidas, 0);
});
