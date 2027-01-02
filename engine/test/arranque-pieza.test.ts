// The four start-up helpers of the piece API: same texts and same keys as the copies they replace.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ServerRuntime, defineFeature, serverPart, type ServerApi } from "../packages/feature/src/index.ts";
import { conmutable } from "../features/interruptor.ts";
import { cortar } from "../features/valores.ts";
import { arranque } from "../packages/feature/src/arranque.ts";

const feature = defineFeature({ id: "prueba", version: 1, describe: "Probe." });
function monta(envolver = (p: ReturnType<typeof serverPart>) => p) {
  let api!: ServerApi, apagada = false;
  const emitted: unknown[][] = [];
  const names = new Map<number, { id: string; nombre: string }>([[1, { id: "g-ana", nombre: "Ana" }], [2, { id: "g-larga", nombre: "ñ".repeat(60) }], [3, { id: "g-vacia", nombre: "  " }]]);
  new ServerRuntime([envolver(serverPart(feature, (a) => { api = a; }))], { log: () => {}, who: (e: number) => names.get(e) ?? null, players: () => [], send: () => {}, tick: () => 0, position: () => null } as never);
  const emit = api.emit, listeners: ((m: Record<string, unknown>) => boolean | void)[] = [];
  const probe: ServerApi = { ...api, emit: (ev, msg, scope) => { emitted.push([ev, msg, scope]); return 1; }, listen: (_f, _e, fn) => { listeners.push(fn); } };
  return { api, probe, emit, emitted, listeners, apaga: () => { apagada = true; return apagada; } };
}

test("nombreDe and clavePersona: the name cut to 40 bytes, the fallbacks and the stored key", () => {
  const { api } = monta();
  assert.equal(api.nombreDe(1), "Ana");
  assert.equal(api.nombreDe(2), cortar("ñ".repeat(60), 40));
  assert.equal(api.nombreDe(3), "Persona 3");
  assert.equal(api.nombreDe(9), "Persona 9");
  assert.equal(api.clavePersona(1), "g-ana");
  assert.equal(api.clavePersona(9), "e9");
});

test("rechazar: only to that player, the reason cut to 160 bytes, through the wrapper's emit", () => {
  const { probe, emitted } = monta();
  const largo = "é\n".repeat(200);
  probe.rechazar(4, largo);
  assert.deepEqual(emitted, [["rechazado", { motivo: cortar(largo, 160) }, { to: 4 }]]);
});

test("ordenDeChat: the first word in lower case, through the wrapper's listen", () => {
  const { probe, listeners } = monta();
  const heard: unknown[][] = [];
  probe.ordenDeChat(["tirar", "dados"], (from, partes, palabra) => { heard.push([from, partes, palabra]); return true; });
  assert.equal(listeners[0]!({ texto: "  Tirar  1d6 oculta ", quien: 7 }), true);
  assert.equal(listeners[0]!({ texto: "tirarlo", quien: 7 }), false);
  assert.equal(listeners[0]!({ texto: "", quien: 7 }), false);
  assert.deepEqual(heard, [[7, ["Tirar", "1d6", "oculta"], "tirar"]]);
});

test("a switched-off piece still says nothing: rechazar goes through the switch's emit", () => {
  let api!: ServerApi, sent = 0, on = true;
  const part = conmutable(serverPart(feature, (a) => { api = a; }));
  const base = { estadoDe: () => ({ get: () => (on ? undefined : { activa: false }), keys: () => [] }), emit: () => { sent++; return 1; }, onTick: () => {}, state: { keys: () => [], delete: () => {}, set: () => true, get: () => undefined }, ...arranque };
  let tick!: (t: number) => void;
  part.setup({ ...base, onTick: (fn: (t: number) => void) => { tick = fn; } } as unknown as ServerApi);
  api.rechazar(1, "x");
  assert.equal(sent, 1);
  on = false; tick(1);
  api.rechazar(1, "x");
  assert.equal(sent, 1);
});
