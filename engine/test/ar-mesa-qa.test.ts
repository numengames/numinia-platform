// AR12: the QA tests of the AR capsule table (one per story) and the remote dartboard of the QA Range. Data tests only: no headset here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aventuraQA, CLAVES_QA, JUECES_QA } from "../packages/server/src/qa-aventura.ts";

const CLAVES = ["ar-planos", "mesa-ar-sesion", "ar-mesa-vista", "ar-mesa-ayuda", "ar-mesa-agarre", "ar-mesa-vuelo", "ar-mesa-orquestador", "ar-mesa-pesca", "ar-mesa-captura", "ar-mesa-dardos", "ar-mesa-recoger", "ar-mesa-recorrido"];
type P = { clave: string; en: string; es: string; enAsk: string; esAsk: string; juez: string; auto?: boolean };
const datos = JSON.parse(readFileSync("packages/server/src/qa-pruebas.json", "utf8")) as { pruebas: P[] };

test("the twelve AR table tests exist once, in both languages, with a real judge", () => {
  assert.equal(new Set(datos.pruebas.map((p) => p.clave)).size, datos.pruebas.length, "keys are unique");
  for (const k of CLAVES) {
    const p = datos.pruebas.filter((x) => x.clave === k);
    assert.equal(p.length, 1, `${k} appears once`);
    for (const c of ["en", "es", "enAsk", "esAsk"] as const) assert.ok(p[0][c].length > 40, `${k}.${c} has words`);
    assert.ok(JUECES_QA.includes(p[0].juez), `${k} has a judge that exists`);
    assert.ok(CLAVES_QA.includes(k), `${k} is a step of the checklist`);
    assert.notEqual(p[0].auto, true, `${k}: the server cannot see the room, so it never ticks it`);
  }
});

test("each test names the way in and keeps the fishing floor-only, darts wall-only rule", () => {
  const por = (k: string) => datos.pruebas.find((p) => p.clave === k)!;
  for (const k of ["ar-mesa-vista", "ar-mesa-pesca", "ar-mesa-captura", "ar-mesa-dardos", "ar-mesa-recoger", "ar-mesa-recorrido"]) {
    assert.match(por(k).es, /Entrar en AR/, `${k}: es names the entry`);
    assert.match(por(k).en, /Enter AR/, `${k}: en names the entry`);
  }
  assert.match(por("ar-mesa-pesca").es, /suelo/); assert.match(por("ar-mesa-pesca").esAsk, /mesa alta/);
  assert.match(por("ar-mesa-dardos").es, /pared/);
  for (const p of datos.pruebas.filter((x) => CLAVES.includes(x.clave))) assert.doesNotMatch(`${p.es} ${p.en}`, /\b(fps|debug|depuraci)/i, `${p.clave}: no invented debug info`);
});

test("no judge holds more than 14 tests and the adventures carry the new steps in both languages", () => {
  const por = new Map<string, number>();
  for (const p of datos.pruebas) por.set(p.juez, (por.get(p.juez) ?? 0) + 1);
  for (const [j, n] of por) assert.ok(n <= 14, `${j} holds ${n}`);
  for (const idioma of ["en", "es"] as const) {
    const texto = aventuraQA(idioma, { x: 10, z: -4 }).misiones.map((m) => m.texto).join("\n");
    for (const k of CLAVES) assert.ok(texto.includes(`"${k}"`), `${idioma}: ${k} is in a judge's adventure`);
  }
});

test("the QA Range dartboard is remote, so the AR wall can join it", () => {
  const d = JSON.parse(readFileSync("plantillas/qa-range/entorno/dardos.json", "utf8")) as { sitios: { id: string; remoto?: boolean }[] };
  assert.equal(d.sitios.length, 1);
  assert.equal(d.sitios[0].remoto, true);
});
