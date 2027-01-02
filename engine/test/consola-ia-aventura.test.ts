// The QA adventure of the AI console (consola-ia, story 7): «the console judge» of QA mode (qa-pruebas.json) holds one test per thing a person does with the
// console of an AI's bubble. A test that waits for its story carries `llegaCon` and is not on the list; deleting that one field puts it on it (the recording test woke
// up when stories 3 and 4 joined, the conversation one with story 5: today none waits). Here: the judge and its steps load in both languages with the engine's own validator, the waiting tests join in order by deleting the field, the
// words name the console's real buttons and keys (so a renamed button breaks this test, not a tester), and the keys are the plain ones the session log keeps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aventuraDe, aventuraQA, JUECES_QA, MISIONES_QA, PENDIENTES_QA } from "../packages/server/src/qa-aventura.ts";
import type { DatosQA } from "../packages/server/src/qa-aventura.ts";
import { cargarAventura, VEREDICTOS_QA } from "../features/misiones/formato.ts";
import { ACCIONES } from "../apps/plaza/teclas.ts";
import { es } from "../apps/plaza/consola-ia-es.ts";
import { en } from "../apps/plaza/consola-ia-en.ts";

const JUEZ = "qa-juez-consola", MISION = "qa-pruebas-consola";
const DATOS: DatosQA = JSON.parse(readFileSync(new URL("../packages/server/src/qa-pruebas.json", import.meta.url), "utf8"));
const delJuez = DATOS.pruebas.filter((p) => p.juez === JUEZ);
const cargar = (q: { misiones: { fichero: string; texto: string }[]; pnj: { fichero: string; texto: string }[] }) => { const r = cargarAventura({ misiones: q.misiones, pnj: q.pnj, cosas: [] }); assert.deepEqual(r.issues, []); return r.aventura; };
const pasosDe = (A: ReturnType<typeof cargar>) => A.misiones.get(MISION)!.pasos.map((p) => p.id);

test("the console judge is on the list: the eight steps a person can do (record and conversation included), in order, in both languages, each answered with the three verdicts", () => {
  assert.ok(JUECES_QA.includes(JUEZ) && MISIONES_QA.includes(MISION));
  for (const idioma of ["en", "es"]) {
    const A = cargar(aventuraQA(idioma));
    assert.deepEqual(pasosDe(A), ["consola-entrar", "consola-escribir", "consola-escuchar", "consola-teclas", "consola-grabar", "consola-conversacion", "consola-salir", "consola-rincon"], "enter, write, listen, keys, record, converse, leave, find the resident's corner");
    const juez = A.pnjs.get(JUEZ)!;
    assert.ok(juez.dialogo.entradas.length <= 16, "a person holds at most 16 dialogue entries");
    for (const id of pasosDe(A)) {
      const nodo = juez.dialogo.nodos[`prueba-${id}`];
      assert.deepEqual(nodo.opciones.filter((o) => o.qa).map((o) => o.qa), VEREDICTOS_QA.map((veredicto) => ({ prueba: id, veredicto })), `${id}: one answer per verdict`);
      assert.match(nodo.texto, /\?/);
    }
  }
  assert.match(cargar(aventuraQA("es")).misiones.get(MISION)!.titulo, /consola de la IA/);
  assert.match(cargar(aventuraQA("en")).misiones.get(MISION)!.titulo, /AI console/);
});

test("no test waits for a story any more; the `llegaCon` mechanism still holds back a test written ahead and puts it in its place when the field is deleted", () => {
  assert.deepEqual(PENDIENTES_QA, [], "story 5 woke the conversation test: nothing waits");
  assert.deepEqual(DATOS.pruebas.filter((p) => p.llegaCon !== undefined), [], "no leftover `llegaCon` on a test whose piece is in");
  for (const idioma of ["en", "es"]) assert.deepEqual(pasosDe(cargar(aventuraQA(idioma))), delJuez.map((p) => p.clave), "all eight, in the order of the list");
  // the mechanism, with a test written ahead (a copy: the real list is untouched)
  const dormida: DatosQA = { ...DATOS, pruebas: DATOS.pruebas.map((p) => (p.clave === "consola-conversacion" ? { ...p, llegaCon: "consola-ia: story X" } : p)) };
  for (const idioma of ["en", "es"]) assert.deepEqual(pasosDe(cargar(aventuraDe(dormida, idioma))), ["consola-entrar", "consola-escribir", "consola-escuchar", "consola-teclas", "consola-grabar", "consola-salir", "consola-rincon"], "a waiting test is not a step");
});

test("the words name the console's real buttons and keys, so a renamed button breaks this test and not a tester", () => {
  const por = (clave: string) => DATOS.pruebas.find((p) => p.clave === clave)!;
  assert.ok(por("consola-escribir").es.includes(`«${es.escribir}»`) && por("consola-escribir").en.includes(`«${en.escribir}»`), "«Write» button");
  assert.ok(por("consola-escuchar").es.includes(`«${es.escuchar}»`) && por("consola-escuchar").en.includes(`«${en.escuchar}»`), "«Listen» button");
  assert.ok(por("consola-escribir").es.includes("«hola»") && por("consola-escribir").en.includes("«hello»"));
  assert.ok(por("consola-escribir").esAsk.includes(`«${es.tu}: hola»`) && por("consola-escribir").enAsk.includes(`«${en.tu}: hello»`), "the strip says «Tú: hola» / «You: hello»");
  const escuchar = ACCIONES.find((a) => a.id === "ia-escuchar")!;
  assert.ok(escuchar, "the Keymap has the action the test names");
  const letra = (a: { defecto: readonly string[] }) => a.defecto[0].replace(/^Key/, "");
  assert.ok(por("consola-escuchar").es.includes(`(${letra(escuchar)})`) && por("consola-escuchar").en.includes(`(${letra(escuchar)})`), "the default key of «Listen» is the one written");
  assert.ok(escuchar.nombre.startsWith("Listen again") && escuchar.es.startsWith("Escuchar otra vez") && por("consola-teclas").es.includes("«Escuchar otra vez»") && por("consola-teclas").en.includes("«Listen again»"), "the Controls row is named as the Keymap names it");
  assert.ok(es.escuchar && es.parar, "the console still has «Listen» and «Stop»");
  // the recording test names what the page really shows when recording: the buttons, the key of the Keymap, the first-time notice, Esc, and what the strip says
  const grabar = ACCIONES.find((a) => a.id === "ia-grabar")!;
  assert.ok(grabar, "the Keymap has the action the recording test names");
  const g = por("consola-grabar");
  for (const [idioma, t] of [["es", es], ["en", en]] as const) {
    const frase = g[idioma], ask = g[idioma === "es" ? "esAsk" : "enAsk"];
    assert.ok(frase.includes(`«${t.hablar}» (${letra(grabar)})`), `${idioma}: the «${t.hablar}» button and its default key`);
    assert.ok(frase.includes(`«${t.enviarGrab}» (${letra(grabar)})`), `${idioma}: the «${t.enviarGrab}» button (the same key stops and sends)`);
    assert.ok(frase.includes(`«${t.aceptar}»`), `${idioma}: the first-time notice is accepted with «${t.aceptar}»`);
    assert.ok(frase.includes("Esc"), `${idioma}: Esc cancels`);
    assert.ok(ask.includes(`«${t.entendido.split("{texto}")[0].replace(/«$/, "").trim()} …»`), `${idioma}: the strip says «${t.entendido.split("{texto}")[0].trim()}…»`);
  }
  assert.match(grabar.nombre, /again to stop and send; Esc cancels/, "the Keymap says the same as the test: again to stop and send, Esc cancels");
  // the conversation test names the real buttons, says that they have NO default key (so it points at Settings › Controls), and Esc, in both languages
  const conversar = ACCIONES.find((a) => a.id === "ia-conversar")!, cortar = ACCIONES.find((a) => a.id === "ia-cortar")!;
  assert.ok(conversar && cortar, "the Keymap has the two actions the conversation test names");
  assert.deepEqual([conversar.defecto, cortar.defecto], [[], []], "«Conversation» and «Cut» have no default key: the test must not name one");
  assert.ok(conversar.nombre.startsWith("Conversation with the AI") && cortar.nombre.startsWith("Cut the AI"), "the Controls rows are named as the Keymap names them");
  const c = por("consola-conversacion");
  for (const [idioma, t, controles] of [["es", es, "Ajustes › Controles"], ["en", en, "Settings › Controls"]] as const) {
    const frase = c[idioma], ask = c[idioma === "es" ? "esAsk" : "enAsk"];
    for (const b of [t.conversar, t.cortar]) assert.ok(frase.includes(`«${b}»`), `${idioma}: «${b}» is a real button of the console`);
    assert.ok(frase.includes(controles) && frase.includes("Esc"), `${idioma}: where to bind a key (${controles}) and Esc`);
    assert.ok(ask.includes(`«${t.cortar}»`) && ask.includes(`«${t.terminarConv}»`), `${idioma}: the question names «${t.cortar}» and «${t.terminarConv}», both real buttons`);
    assert.ok(!/\((?:[A-Z]|Intro|Enter)\)/.test(frase), `${idioma}: no default key is named for a verb that has none`);
  }
});

test("the keys of the console's tests are plain, unique and none repeats the key of another judge", () => {
  const todas = DATOS.pruebas.map((p) => p.clave);
  assert.equal(new Set(todas).size, todas.length, "no key twice in the whole list");
  for (const p of delJuez) assert.match(p.clave, /^consola-[a-z0-9-]{1,23}$/, "the session log keeps `[a-z0-9-]{1,32}`");
  assert.equal(delJuez.length, 8);
  assert.deepEqual(DATOS.jueces.filter((j) => j.id === JUEZ).length, 1);
});
