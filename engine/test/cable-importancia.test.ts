import { test } from "node:test";
import assert from "node:assert/strict";
import { ACCIONES } from "../features/disparadores/feature.ts";
import { readFileSync } from "node:fs";
import { leerReceptor, leerDisparadores } from "../features/disparadores/server.ts";
import { familiaDe, FAMILIAS, estiloDe, familiaPrincipal } from "../features/disparadores/importancia.ts";

const opcion = (valor: string) => ({ valor, texto: valor });
const ctx = { objetos: [opcion("Lamp")], movedores: [opcion("lift")], misiones: [opcion("start")], sonidos: [opcion("bell")] };

test("wire families: every receiver accepted by the server, including moving an object rather than a person", () => {
  const cases = [
    [{ accion: "muestra", objeto: "Lamp" }, "decorado"],
    [{ accion: "oculta", objeto: "Lamp" }, "decorado"],
    [{ accion: "mueve", objeto: "lift", lado: "b" }, "decorado"],
    [{ accion: "da_aspecto", aspecto: "propio" }, "decorado"],
    [{ accion: "da_paso", mision: "start", paso: 1 }, "mision"],
    [{ accion: "teletransporta", x: 0, z: 2 }, "mueve"],
    [{ accion: "abre_enlace", enlace: "https://example.org" }, "mueve"],
    [{ accion: "vuelve_a_seguro" }, "mueve"],
    [{ accion: "suena", sonido: "bell" }, "efectos"],
    [{ accion: "explota", x: 0, z: 0 }, "efectos"],
    [{ accion: "explota", objeto: "Lamp" }, "efectos"],
  ] as const;
  assert.deepEqual(new Set(cases.map(([r]) => r.accion)), new Set(ACCIONES));
  for (const [r, expected] of cases) {
    const parsed = leerReceptor(r);
    assert.notEqual(typeof parsed, "string");
    assert.equal(familiaDe(parsed, ctx), expected, r.accion);
  }
  assert.deepEqual(Object.values(FAMILIAS).map((f) => f.color), ["#EFA517", "#5D9BD6", "#8FC46B", "#8A7D72", "#F35059"]);
  assert.equal(familiaDe({ accion: "future" }, ctx), "decorado");
});

test("wire families: invalid receivers and absent targets are broken, not a missing catalogue", () => {
  for (const r of [null, {}, { accion: "muestra" }, { accion: "oculta", objeto: "Gone" },
    { accion: "mueve", objeto: "Lamp" }, { accion: "mueve", objeto: "lift", lado: "c" },
    { accion: "explota", objeto: "Gone", x: 1, z: 2 }, { accion: "explota", sitio: "mar", x: 0, z: 1 },
    { accion: "teletransporta", x: NaN, z: 1 }, { accion: "da_paso", mision: "missing" },
    { accion: "abre_enlace", enlace: "not a link" }, { accion: "suena", sonido: "gone" },
    { accion: "da_aspecto", aspecto: "" }]) assert.equal(familiaDe(r, ctx), "roto", JSON.stringify(r));
  const named = { accion: "muestra", objeto: "o1" };
  assert.equal(familiaDe(named), "decorado");
  assert.equal(familiaDe(named, { objetos: [] }), "roto");
  assert.equal(familiaDe(named, { ...ctx, idsObjetos: new Set(["o1"]) }), "decorado");
});

test("wire families: a mixed wire keeps action order and verbs, broken outranks the highest family", () => {
  const sound = estiloDe({ accion: "suena", sonido: "bell" }, ctx, "es");
  const step = estiloDe({ accion: "da_paso", mision: "start" }, ctx, "en");
  const broken = estiloDe({ accion: "muestra", objeto: "Gone" }, ctx, "es");
  assert.equal(sound.icono, "music-notes");
  assert.match(sound.verbo, /suena/);
  assert.match(step.verbo, /step/);
  assert.match(broken.verbo, /muestra/);
  assert.equal(broken.icono, "prohibit");
  assert.equal(familiaPrincipal([sound.familia, step.familia]), "mision");
  assert.equal(familiaPrincipal([step.familia, broken.familia]), "roto");
});

test("QA range: five families on physical wires in both languages and one deliberately missing sign", () => {
  const read = (file: string) => readFileSync(new URL(`../plantillas/qa-range/${file}`, import.meta.url), "utf8");
  const objetos = read("datos/objetos.jsonl").trim().split("\n").map((l) => JSON.parse(l))
    .filter((o) => o.op === "s").map((o) => opcion(o.value.nombre ?? o.key));
  for (const es of [false, true]) {
    const path = es ? "aventura/idiomas/es.entorno.disparadores.json" : "entorno/disparadores.json";
    const { disparadores, problemas } = leerDisparadores(JSON.parse(read(path)));
    assert.deepEqual(problemas, []);
    const m = JSON.parse(read(`aventura/${es ? "idiomas/es.misiones." : "misiones/"}cable-colores.json`));
    assert.equal(m.id, "cable-colores");
    assert.ok(Buffer.byteLength(m.descripcion) <= 300);
    const examples = disparadores.filter((d) => d.tipo === "boton" && (d.id.startsWith("colour-") || d.id === "blast-ground"));
    const actions = examples.flatMap((d) => d.receptores.map((r) => ({ id: d.id, familia: familiaDe(r, { objetos, misiones: [opcion(m.id)] }) })));
    assert.deepEqual(new Set(actions.map((a) => a.familia)), new Set(Object.keys(FAMILIAS)));
    assert.deepEqual(actions.filter((a) => a.familia === "roto").map((a) => a.id), ["colour-lost"]);
  }
});
