// `afecta`: a feature says which table of the simulation its shared state feeds, and the runtime moves that version without naming it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defineFeature, serverPart, ServerRuntime } from "../packages/feature/src/index.ts";
import type { Afecta, ServerApi, ServerHost } from "../packages/feature/src/index.ts";
import { trampolin } from "../features/trampolin/feature.ts";
import { trepar } from "../features/trepar/feature.ts";

const fields = { activa: { kind: "bool", default: true } } as const;
const state = { describe: "One switch.", fields };
const decl = (id: string, afecta?: Afecta) => defineFeature({ id, version: 1, describe: "Stand-in.", state, ...(afecta ? { afecta } : {}) });
const host: ServerHost = { send: () => {}, players: () => [], position: () => null, tick: () => 0, log: () => {} };

/** A runtime with one stand-in feature, and how far each version moves with one call. */
function montar(afecta?: Afecta) {
  let api!: ServerApi;
  const rt = new ServerRuntime([serverPart(decl("pieza", afecta), (a) => { api = a; })], host);
  const mueve = (fn: (s: ServerApi["state"]) => void) => {
    const [p, s] = [rt.padsVersion, rt.solidsVersion];
    fn(api.state);
    return { pads: rt.padsVersion - p, solidos: rt.solidsVersion - s };
  };
  return mueve;
}

test("pads: every set and every delete moves padsVersion", () => {
  const m = montar("pads");
  assert.deepEqual(m((s) => s.set("a", { activa: true })), { pads: 1, solidos: 0 });
  assert.deepEqual(m((s) => s.set("a", { activa: true })), { pads: 1, solidos: 0 });
  assert.deepEqual(m((s) => s.delete("a")), { pads: 1, solidos: 0 });
  assert.deepEqual(m((s) => s.delete("a")), { pads: 0, solidos: 0 });
});

test("solidos: a set that changes the entry and a delete move solidsVersion", () => {
  const m = montar("solidos");
  assert.deepEqual(m((s) => s.set("mundo", { activa: true })), { pads: 0, solidos: 1 });
  assert.deepEqual(m((s) => s.set("mundo", { activa: true })), { pads: 0, solidos: 0 });
  assert.deepEqual(m((s) => s.set("mundo", { activa: false })), { pads: 0, solidos: 1 });
  assert.deepEqual(m((s) => s.delete("mundo")), { pads: 0, solidos: 1 });
});

test("without afecta neither version moves", () => {
  const m = montar();
  assert.deepEqual(m((s) => s.set("mundo", { activa: true })), { pads: 0, solidos: 0 });
  assert.deepEqual(m((s) => s.delete("mundo")), { pads: 0, solidos: 0 });
});

test("a wrong afecta refuses the feature and says how to fix it", () => {
  assert.match(decl("pieza", "pad" as Afecta).issues[0]!.message, /one of pads, solidos/);
  const sinEstado = defineFeature({ id: "pieza", version: 1, describe: "Stand-in.", afecta: "pads" });
  assert.equal(sinEstado.issues[0]!.path, "pieza.afecta");
  assert.match(sinEstado.issues[0]!.message, /declare the state/);
});

test("the two features the simulation reads declare it", () => {
  assert.deepEqual([trampolin.afecta, trampolin.issues], ["pads", []]);
  assert.deepEqual([trepar.afecta, trepar.issues], ["solidos", []]);
});
