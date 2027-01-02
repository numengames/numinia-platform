// A verb of a piece that is off is refused with how to turn it on (features/interruptor.ts), in the world's language.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Msg, ServerApi, ServerPart } from "../packages/feature/src/index.ts";
import { textoApagada } from "../features/interruptor.ts";
import { arranque } from "../packages/feature/src/arranque.ts";
import { crearAsiento } from "../features/asiento/server.ts";
import { crearAspecto } from "../features/aspecto/server.ts";
import { crearBaculo } from "../features/baculo/server.ts";
import { crearJetpack } from "../features/jetpack/server.ts";
import { crearTrepar } from "../features/trepar/server.ts";

/** A bare server for one piece: it keeps the verbs the piece listens to and what it refuses; everything else does nothing. */
function sola(parte: ServerPart) {
  const verbos = new Map<string, (e: number, m: Msg) => unknown>(), rechazos: string[] = [];
  const vacio = { get: () => undefined, set: () => true, delete: () => {}, keys: () => [] };
  const propio: Record<string, unknown> = {
    ...arranque, state: vacio, store: vacio, players: () => [], trepas: () => [], tick: () => 0, puede: () => true, trepar: () => true,
    on: (intent: string, fn: (e: number, m: Msg) => unknown) => { verbos.set(intent, fn); },
    emit: (ev: string, m: Msg) => { if (ev === "rechazado") rechazos.push(String(m.motivo)); return 1; },
  };
  parte.setup(new Proxy(propio, { get: (o, k) => (k in o ? o[k as string] : () => undefined) }) as unknown as ServerApi);
  return (intent: string, m: Msg = {}): string[] => { rechazos.length = 0; verbos.get(intent)!(1, m); return [...rechazos]; };
}

type Pieza = Parameters<typeof textoApagada>[1];
const PIEZAS: { id: Pieza; crear: (activa: boolean, idioma?: string) => ServerPart; verbos: [string, Msg][] }[] = [
  { id: "asiento", crear: (activa, i) => crearAsiento({ activa }, undefined, i), verbos: [["sentar", { cosa: "a" }], ["levantar", {}]] },
  { id: "aspecto", crear: (activa, i) => crearAspecto({ activa }, undefined, undefined, i), verbos: [["usar", { cosa: "a" }], ["cambiar", { cosa: "a", aspecto: "x" }], ["volver", {}], ["dar", { aspecto: "x", a: "todos" }]] },
  { id: "baculo", crear: (activa, i) => crearBaculo({ activa }, undefined, i), verbos: [["coger", { cosa: "b9" }], ["soltar", {}], ["pasar", { a: "" }], ["recuperar", {}], ["cantidad", { n: 9 }]] },
  { id: "jetpack", crear: (activa, i) => crearJetpack({ activa }, undefined, i), verbos: [["coger", { cosa: "m9" }], ["equipar", {}], ["quitarse", {}], ["despegar", { activa: true }], ["despegar", { activa: false }]] },
  { id: "trepar", crear: (activa, i) => crearTrepar({ activa }, undefined, i), verbos: [["trepar", { on: true }]] },
];

for (const p of PIEZAS) {
  test(`${p.id} off: every verb says how to turn it on, in the world's language`, () => {
    for (const idioma of [undefined, "es", "en"]) {
      const usar = sola(p.crear(false, idioma));
      for (const [verbo, m] of p.verbos) assert.deepEqual(usar(verbo, m), [textoApagada(idioma, p.id)], `${verbo} (${idioma})`);
    }
    assert.match(textoApagada("es", p.id), /apagad.*Funcionalidades/);
    assert.match(textoApagada("en", p.id), /switched off.*Features/);
  });

  test(`${p.id} on: no verb says it is off`, () => {
    const usar = sola(p.crear(true));
    for (const [verbo, m] of p.verbos) assert.ok(!usar(verbo, m).includes(textoApagada("es", p.id)), verbo);
  });
}

test("trepar off: letting go is still accepted in silence", () => {
  assert.deepEqual(sola(crearTrepar({ activa: false }))("trepar", { on: false }), []);
});
