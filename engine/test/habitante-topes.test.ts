// What habitante@1 allows and refuses at the edges of the limits it takes from the pieces: gestures, sizes, building.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validarHabitante, GESTOS_HABITANTE, FRASE_MAX } from "../packages/agent/src/formato.ts";
import { GESTOS } from "../features/gestos/feature.ts";

const base = {
  formato: "habitante@1", id: "guia", nombre: "Guía", descripcion: "d", responsable: "r", escalon: 0,
  ruta: [{ x: 0, z: 0 }], pausa: 1, saludo: { radio: 3, cada: 60, frases: ["hola"] }, respuestas: [], siNoEntiende: "?",
};
const paths = (extra: object): string[] => {
  const r = validarHabitante({ ...base, ...extra });
  return r.ok ? [] : r.issues.map((i) => i.path.replace("habitante.", ""));
};
const saludo = (extra: object) => ({ saludo: { ...base.saludo, ...extra } });

test("an inhabitant may ask for «saludar» and «bailar», and no other gesture of the piece", () => {
  assert.deepEqual([...GESTOS_HABITANTE], ["saludar", "bailar"]);
  for (const g of [...GESTOS, "volar", ""]) {
    assert.deepEqual(paths(saludo({ gesto: g })), g === "saludar" || g === "bailar" ? [] : ["saludo.gesto"], g);
  }
});

test("text sizes: a chat message is 200 bytes, a greeting 160, a planted object's name 60", () => {
  assert.equal(FRASE_MAX, 200);
  const x = (n: number) => "palabras ".repeat(40).slice(0, n - 1) + "x"; // short words: a long unbroken run reads as a key
  for (const k of ["descripcion", "siNoEntiende"]) {
    assert.deepEqual(paths({ [k]: x(200) }), []);
    assert.deepEqual(paths({ [k]: x(201) }), [k]);
  }
  assert.deepEqual(paths({ respuestas: [{ si: ["si"], dice: x(200) }] }), []);
  assert.deepEqual(paths({ respuestas: [{ si: ["si"], dice: x(201) }] }), ["respuestas[0]"]);
  assert.deepEqual(paths(saludo({ frases: [x(160)] })), []);
  assert.deepEqual(paths(saludo({ frases: [x(161)] })), ["saludo.frases"]);
  const apariencia = (objeto: string) => ({ apariencia: { modelo: "a".repeat(64), objeto } });
  assert.deepEqual(paths(apariencia(x(60))), []);
  assert.deepEqual(paths(apariencia(x(61))), ["apariencia.objeto"]);
});

test("building by talking: escalón 4 only, 1 to 1000 things per person and day", () => {
  for (const escalon of [0, 2, 4]) {
    for (const obraPorPersona of [0, 1, 1000, 1001, 1.5]) {
      const ok = escalon === 4 && (obraPorPersona === 1 || obraPorPersona === 1000);
      assert.deepEqual(paths({ escalon, cerebro: { persona: "p", obraPorPersona } }), ok ? [] : ["cerebro.obraPorPersona"], `${escalon} ${obraPorPersona}`);
    }
  }
});
