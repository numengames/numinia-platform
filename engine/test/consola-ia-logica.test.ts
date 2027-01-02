// consola-ia-logica: the console's counter, turn line, «something to cut» and the headset's facts, run in node.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mmss, sinTeclas, textoFase, cortableAhora, estadoVR, type ContextoVR } from "../apps/plaza/consola-ia-logica.ts";
import { textos } from "../apps/plaza/consola-ia-nucleo.ts";

const contexto = (cambios: Partial<ContextoVR> = {}): ContextoVR => ({
  ahora: () => 0, oido: { hablando: () => false, guardada: () => null }, sonandoIa: () => null, ficha: () => null,
  conv: { activa: () => false, ia: () => -1, fase: () => "apagada" }, actual: () => ({ ia: 7, nombre: "Ada", vueltas: [] }),
  grab: { grabando: () => false, paraQuien: () => -1, estado: () => null }, idioma: () => "es", textos: () => textos("es"),
  nombreDe: (_, n) => n, iniciando: () => false, pidiendoAviso: () => -1, nota: () => "", ...cambios,
});

test("counter, keyboard and turn line", () => {
  assert.equal(mmss(7), "0:07");
  assert.equal(mmss(65), "1:05");
  assert.equal(sinTeclas("movil-horizontal"), true);
  assert.equal(sinTeclas("pc", () => true), true);
  assert.equal(sinTeclas(undefined), false);
  assert.equal(textoFase("escuchando", "Ada", textos("es")), textos("es").convEscuchando.replace("{nombre}", "Ada"));
  assert.equal(textoFase("apagada", "Ada", textos("es")), "");
});

test("something to cut and what the headset reads", () => {
  assert.equal(cortableAhora(contexto(), 7), false);
  assert.equal(cortableAhora(contexto({ sonandoIa: () => 7 }), 7), true);
  assert.equal(cortableAhora(contexto({ conv: { activa: () => true, ia: () => 7, fase: () => "pensando" } }), 7), true);
  assert.equal(estadoVR(contexto({ actual: () => null })).dentro, false);
  const v = estadoVR(contexto({ sonandoIa: () => 7, pidiendoAviso: () => 7, nota: () => "hola" }));
  assert.deepEqual([v.dentro, v.nombre, v.sonando, v.avisoPendiente, v.nota, v.cortable, v.fase], [true, "Ada", true, true, "hola", true, ""]);
});
