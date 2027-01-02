import { test } from "node:test";
import assert from "node:assert/strict";
import { fraseDeCadena, moverPaso } from "../features/disparadores/cable-cadena.ts";

const boton = { tipo: "boton", nombre: "A" };
const luz = { accion: "muestra", objeto: "Luz" }, sonido = { accion: "suena", sonido: "campana" };
const fin = { accion: "da_paso", mision: "torre", paso: 0 };

test("a delay before step two differs from the wait before pressing again", () => {
  const d = { ...boton, cooldown: 5, receptores: [luz, { ...sonido, espera: 2 }] };
  assert.equal(fraseDeCadena(d), "Cuando alguien pulse “A”: 1, muestra “Luz”; espera 2 s; 2, hace sonar “campana”. Para volver a pulsar: 5 s.");
  assert.equal(fraseDeCadena(d, "en-US"), "When someone presses “A”: 1, it shows “Luz”; wait 2 s; 2, it plays the sound “campana”. Before pressing again: 5 s.");
});

test("reordering the draft renumbers its steps and preserves the source", () => {
  const antes = [luz, sonido, fin];
  const pasos = moverPaso(antes, 2, -1);
  assert.deepEqual(pasos, [luz, fin, sonido]);
  assert.deepEqual(antes, [luz, sonido, fin]);
  assert.deepEqual(moverPaso(pasos, 1, 1), antes);
  assert.deepEqual(moverPaso(pasos, 0, -1), pasos);
  assert.deepEqual(moverPaso(pasos, 2, 1), pasos);
  assert.equal(fraseDeCadena({ ...boton, receptores: pasos }),
    "Cuando alguien pulse “A”: 1, muestra “Luz”; 2, avanza la aventura “torre” al paso 0; 3, hace sonar “campana”.");
});

test("a broken destination keeps its number and exit actions are separate", () => {
  const d = { ...boton, tipo: "zona", receptores: [luz, sonido], alSalir: [sonido] };
  assert.match(fraseDeCadena(d, "es", { objetos: [] }), /1, muestra “Luz” .*Destino no válido; 2, .*Cuando salga la última persona: 1, hace sonar/);
  assert.match(fraseDeCadena(d, "en", { objetos: [] }), /1, it shows “Luz” .*; 2, .*: 1, it plays/);
});

test("one action: preserve literal names without interpreting placeholders", () => {
  const nombre = `A <&> {objeto} “B”`;
  assert.equal(fraseDeCadena({ ...boton, nombre, receptores: [{ ...luz, objeto: "{nombre}" }] }),
    `Cuando alguien pulse “${nombre}”: 1, muestra “{nombre}”.`);
});
