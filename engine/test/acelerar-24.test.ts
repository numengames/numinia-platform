// mision@1 `aprendizaje`: optional learning and validation notes. They round-trip, errors name their path, and they
// change neither what the quest does, its evaluation nor what reaches the player.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cargarAventura, leerMision, LIM_APRENDIZAJE } from "../features/misiones/formato.ts";
import { calcular } from "../features/misiones/evaluacion.ts";

const QUEST = {
  formato: "mision@1", id: "demo", titulo: "Demo", descripcion: "A demo quest.",
  pasos: [{ id: "go", tipo: "llega_a", texto: "Go", x: 0, z: 0, lugar: "There" }], evaluacion: { tiempo: { referencia_min: 1, resta_por_minuto: 5 } },
};
const NOTES = {
  pregunta: "Does arriving count?", utilidad: "Checks arrival.", experiencia: "Walking to a mark.", funcion: "llega_a",
  evidencia: "The server's step event.", expectativas: "The step is done once.", fuentes: ["Field notes, 2026", "https://example.org/a"],
  duracion_orientativa_min: 22,
};
const read = (aprendizaje: unknown) => leerMision({ ...QUEST, aprendizaje });
const paths = (aprendizaje: unknown): string[] => { const r = read(aprendizaje); return r.ok ? [] : r.issues.map((i) => i.path); };

test("round trip: every field is kept, survives JSON and reads back the same", () => {
  const first = read(NOTES);
  assert.ok(first.ok);
  assert.deepEqual(first.value.aprendizaje, NOTES);
  const again = read(JSON.parse(JSON.stringify(first.value.aprendizaje)));
  assert.ok(again.ok);
  assert.deepEqual(again.value, first.value);
});

test("every field is optional and an absent block leaves no key", () => {
  const without = leerMision(QUEST);
  assert.ok(without.ok && !("aprendizaje" in without.value));
  for (const [k, v] of Object.entries(NOTES)) {
    const r = read({ [k]: v });
    assert.ok(r.ok, k);
    assert.deepEqual(r.value.aprendizaje, { [k]: v });
  }
  assert.deepEqual(paths({}), []);
});

test("errors name the path of what is wrong", () => {
  assert.deepEqual(paths("x"), ["aprendizaje"]);
  assert.deepEqual(paths(null), ["aprendizaje"]);
  assert.deepEqual(paths({ verdict: "passed" }), ["aprendizaje.verdict"]);
  for (const k of ["pregunta", "utilidad", "experiencia", "funcion", "evidencia", "expectativas"] as const) {
    assert.deepEqual(paths({ [k]: "" }), [`aprendizaje.${k}`]);
    assert.deepEqual(paths({ [k]: 3 }), [`aprendizaje.${k}`]);
    assert.deepEqual(paths({ [k]: "a".repeat(LIM_APRENDIZAJE[k] + 1) }), [`aprendizaje.${k}`]);
    assert.deepEqual(paths({ [k]: "a".repeat(LIM_APRENDIZAJE[k]) }), []);
  }
  assert.deepEqual(paths({ fuentes: [] }), ["aprendizaje.fuentes"]);
  assert.deepEqual(paths({ fuentes: "a book" }), ["aprendizaje.fuentes"]);
  assert.deepEqual(paths({ fuentes: Array(9).fill("a") }), ["aprendizaje.fuentes"]);
  assert.deepEqual(paths({ fuentes: ["ok", ""] }), ["aprendizaje.fuentes[1]"]);
  for (const n of [0, 1.5, 1000, "22"]) assert.deepEqual(paths({ duracion_orientativa_min: n }), ["aprendizaje.duracion_orientativa_min"], String(n));
});

test("the notes change nothing else: same quest, same evaluation, even long past the indicative duration", () => {
  const load = (quest: object) => {
    const r = cargarAventura({ misiones: [{ fichero: "misiones/demo.json", texto: JSON.stringify(quest) }], pnj: [], cosas: [] });
    assert.deepEqual(r.issues, []);
    return r.aventura.misiones.get("demo")!;
  };
  const plain = load(QUEST), noted = load({ ...QUEST, aprendizaje: NOTES });
  const { aprendizaje, ...rest } = noted;
  assert.deepEqual(aprendizaje, NOTES);
  assert.deepEqual(rest, plain);
  const late = 3 * NOTES.duracion_orientativa_min * 60_000;
  assert.deepEqual(calcular(noted, noted.evaluacion!, {}, 0, [], late), calcular(plain, plain.evaluacion!, {}, 0, [], late));
});
