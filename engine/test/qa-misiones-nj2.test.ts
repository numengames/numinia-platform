// The QA missions of the night-batch stories (clap and floor sit, headset controls, automatic animations, capsules, text at 200 %) and the
// downed-state station they need in the QA Range template. Data tests: the steps exist in both languages, no judge is over its 14, the
// template really carries a guardian and a loadable derribado.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aventuraQA, CLAVES_QA, JUECES_QA } from "../packages/server/src/qa-aventura.ts";
import { leerDerribado } from "../features/derribado/server.ts";

const NUEVAS = ["gesto-aplaudir", "gesto-sentarse-suelo", "anim-caida", "anim-flotar", "anim-coger", "anim-derribado", "vr-gesto", "vr-impulso", "vr-volar", "vr-ir",
  "capsulas-lanzar", "capsulas-usar", "capsulas-no", "capsulas-recoger", "texto-grande", "texto-grande-ajustes", "toque-44-movil", "texto-grande-movil", "texto-normal"];
const datos = JSON.parse(readFileSync("packages/server/src/qa-pruebas.json", "utf8")) as { pruebas: { clave: string; en: string; es: string; enAsk: string; esAsk: string; juez: string }[] };

test("the night-batch missions exist once, with their words in both languages", () => {
  for (const k of NUEVAS) {
    assert.ok(CLAVES_QA.includes(k), `${k} is a step of the checklist`);
    const p = datos.pruebas.filter((x) => x.clave === k);
    assert.equal(p.length, 1, `${k} appears once`);
    for (const campo of ["en", "es", "enAsk", "esAsk"] as const) assert.ok(p[0][campo].length > 20, `${k}.${campo} has words`);
    assert.ok(JUECES_QA.includes(p[0].juez), `${k} has a judge that exists`);
  }
  assert.equal(new Set(datos.pruebas.map((x) => x.clave)).size, datos.pruebas.length, "keys are unique");
});

test("no judge holds more than 14 tests (a person holds at most 16 dialogue entries)", () => {
  const por = new Map<string, number>();
  for (const p of datos.pruebas) por.set(p.juez, (por.get(p.juez) ?? 0) + 1);
  for (const [j, n] of por) assert.ok(n <= 14, `${j} holds ${n}`);
});

test("the adventure of each language carries the new steps", () => {
  for (const idioma of ["en", "es"] as const) {
    const A = aventuraQA(idioma, { x: 10, z: -4 });
    const texto = A.misiones.map((m) => m.texto).join("\n");
    for (const k of NUEVAS) assert.ok(texto.includes(`"${k}"`), `${idioma}: ${k} is in a judge's adventure`);
  }
});

test("the QA Range template has the downed-state station: a guardian alone, and a derribado.json the piece accepts", () => {
  const lucha = JSON.parse(readFileSync("plantillas/qa-range/entorno/lucha.json", "utf8")) as { criaturas: { id: string; especie: string; x: number; z: number }[] };
  const guardian = lucha.criaturas.find((c) => c.especie === "guardian-crisalida");
  assert.ok(guardian, "a guardian stands in the template");
  const otros = lucha.criaturas.filter((c) => c !== guardian);
  for (const o of otros) assert.ok(Math.hypot(o.x - guardian.x, o.z - guardian.z) > 30, `the guardian is far from ${o.id}`);
  assert.ok(Math.hypot(guardian.x, guardian.z - 2) > 25, "and from where people appear (it sees 9 m and is leashed to 10 m)");
  const der = leerDerribado(JSON.parse(readFileSync("plantillas/qa-range/entorno/derribado.json", "utf8")));
  assert.ok(der && der.problemas.length === 0, `derribado.json loads clean: ${der?.problemas.join("; ")}`);
  assert.equal(der.valor.activa, true);
  assert.equal(der.valor.tiempoS, 8);
});
