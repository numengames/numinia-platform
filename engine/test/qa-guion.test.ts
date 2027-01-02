// The tests of a QA session as the page holds them (apps/plaza/qa-guion.ts): which one is now, what was answered, what leaves for the server,
// and what the card says about recording. No browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { NOTA_MAX, crearGuion, leerPruebas, textoGrabacion, trozos, type PruebaQA } from "../apps/plaza/qa-guion.ts";
import { phoneStep } from "../apps/plaza/qa-senales.ts";
import { pruebasGuiadas } from "../packages/server/src/qa-lista.ts";
import { startServer } from "../packages/server/src/server.ts";

const P = (clave: string): PruebaQA => ({ clave, bloque: "Block", nombre: clave.toUpperCase(), hacer: `Press [${clave}]`, fijate: "It opens" });
const LISTA = [P("a"), P("b"), P("c")];
function banco(guardado: string | null = null) {
  const r = { guardado, informes: [] as unknown[][], completas: 0 };
  const g = crearGuion({ leer: () => r.guardado, escribir: (t) => { r.guardado = t; }, informar: (...a) => { r.informes.push(a.filter((x) => x !== undefined)); }, alCompletar: () => { r.completas++; }, alCambiar: () => {} });
  g.poner(LISTA);
  return { r, g };
}

test("«Good» is sent and goes on by itself; after the last test comes the summary", () => {
  const { r, g } = banco();
  assert.equal(g.total, 3); assert.equal(g.indice, 0);
  g.marcar("pasa"); assert.equal(g.indice, 1);
  g.marcar("pasa"); g.marcar("pasa");
  assert.equal(g.indice, 2); assert.equal(r.completas, 1);
  assert.deepEqual(r.informes, [["a", "pasa"], ["b", "pasa"], ["c", "pasa"]]);
  assert.deepEqual(g.resumen(), { pasa: 3, en_parte: 0, no_pasa: 0, no_encuentro: 0, sin: 0, pegas: [] });
});

test("a missing control keeps its own count, draft and reason across a break without changing the report wire", () => {
  const { g, r } = banco();
  g.marcar("no_encuentro"); g.escribirNota("no map"); g.plegar(true);
  assert.deepEqual(r.informes, [["a", "no_pasa", "Can't find it"]]);
  const otra = banco(r.guardado);
  assert.equal(otra.g.borrador, "no map"); assert.ok(otra.g.notando && otra.g.plegada);
  otra.g.plegar(false); otra.g.anotar(otra.g.borrador);
  assert.deepEqual(otra.r.informes, [["a", "no_pasa", "Can't find it: no map"]]);
  otra.g.marcar("no_pasa"); otra.g.escribirNota("slow"); otra.g.dejarNota();
  const { no_encuentro, no_pasa, sin } = otra.g.resumen();
  assert.deepEqual([no_encuentro, no_pasa, sin], [1, 1, 1]);
  assert.match(otra.g.informe(), /Can't find it: no map\n2\. Block · B — Bad: slow\n3\. Block · C — Not answered/);
});

test("a new list cannot inherit the draft or folded state of a removed test", () => {
  const { g, r } = banco();
  g.marcar("en_parte"); g.escribirNota("draft"); g.plegar(true);
  const nueva = banco(r.guardado).g; nueva.poner([P("new")]);
  assert.equal(nueva.plegada, false); assert.equal(nueva.notando, false);
  assert.equal(nueva.resumen().sin, 1); assert.doesNotMatch(nueva.informe(), /draft/);
});

test("«Bad» leaves at once, waits for a note, and the note is sent with its verdict", () => {
  const { r, g } = banco();
  g.marcar("no_pasa");
  assert.equal(g.notando, true); assert.equal(g.indice, 0);
  assert.deepEqual(r.informes, [["a", "no_pasa"]], "the verdict is safe even if the page closes now");
  g.anotar("  the title is cut  ");
  assert.deepEqual(r.informes[1], ["a", "no_pasa", "the title is cut"]);
  assert.equal(g.indice, 1); assert.equal(g.notando, false);
  g.marcar("en_parte"); g.anotar("");
  assert.equal(r.informes.length, 3, "nothing written, nothing more sent");
  assert.deepEqual(g.resumen().pegas.map((p) => [p.prueba.clave, p.marca.nota]), [["a", "the title is cut"], ["b", undefined]]);
});

test("a note fits in one report frame in any alphabet", () => {
  const { r, g } = banco();
  g.marcar("no_pasa"); g.anotar("漢".repeat(2000));
  const nota = r.informes[1]![2] as string;
  assert.equal(nota.length, NOTA_MAX);
  assert.ok(new TextEncoder().encode(JSON.stringify({ k: "prueba", clave: "x".repeat(32), veredicto: "en_parte", qa: "x".repeat(40), nota })).length < 1000);
});

test("previous and skip move without answering, and stop at the ends", () => {
  const { r, g } = banco();
  g.anterior(); assert.equal(g.indice, 0);
  g.saltar(); assert.equal(g.indice, 1); g.anterior(); assert.equal(g.indice, 0);
  g.saltar(); g.saltar(); g.saltar();
  assert.equal(r.completas, 1); assert.deepEqual(r.informes, []); assert.equal(g.resumen().sin, 3);
});

test("a reload stays on the same test with its answers; an ended QA starts again", () => {
  const { r, g } = banco();
  g.marcar("no_pasa"); g.anotar("slow"); g.plegar(true);
  const otra = banco(r.guardado).g;
  assert.equal(otra.indice, 1); assert.deepEqual(otra.marca("a"), { veredicto: "no_pasa", nota: "slow" }); assert.equal(otra.plegada, true);
  g.acabar();
  const nueva = banco(r.guardado).g;
  assert.equal(nueva.indice, 0); assert.equal(nueva.marca("a"), undefined);
  for (const roto of ["{", "null", "[]", "7", '{"marcas":{"a":{"veredicto":"x"}}}']) assert.equal(banco(roto).g.resumen().sin, 3, roto);
});

test("the same test answered to a character of the world is shown, never sent twice", () => {
  const { r, g } = banco();
  g.contestada("a", "pasa"); assert.equal(g.indice, 1); assert.equal(g.marca("a")?.veredicto, "pasa");
  g.contestada("unknown", "pasa");
  assert.deepEqual(r.informes, []); assert.equal(g.resumen().pasa, 1);
});

test("back from the summary: the first test without an answer", () => {
  const { g } = banco();
  g.marcar("pasa"); g.saltar(); g.marcar("pasa"); g.seguir();
  assert.equal(g.actual()?.clave, "b");
});

test("a key goes between brackets and comes out as a key", () => {
  assert.deepEqual(trozos("Press [Esc] to close."), [{ texto: "Press ", tecla: false }, { texto: "Esc", tecla: true }, { texto: " to close.", tecla: false }]);
  assert.deepEqual(trozos("No key"), [{ texto: "No key", tecla: false }]);
  assert.equal(trozos("[] [a very long text here]").some((t) => t.tecla), false);
});

test("what the server answers is read without trusting its shape", () => {
  assert.equal(leerPruebas(null), null); assert.equal(leerPruebas({ error: "x" }), null);
  assert.deepEqual(leerPruebas({ pruebas: [] }), []);
  assert.deepEqual(leerPruebas({ pruebas: [null, { clave: 1 }, { clave: "a", hacer: "Do" }] }), [{ clave: "a", bloque: "", nombre: "", hacer: "Do", fijate: "" }]);
});

test("the server reads the tests from the world's own adventures, in the order they ask for each other", () => {
  const paso = (id: string, texto: string, pista?: string) => ({ id, tipo: "habla_con", pnj: "j", texto, ...(pista ? { pista } : {}) });
  const juez = { dialogo: { nodos: { n: { opciones: [["uno", "m1"], ["dos", "m2"]].map(([prueba, mision]) => ({ qa: { prueba, veredicto: "pasa" }, accion: { tipo: "avanzar_paso", mision } })) } } } };
  const mundo: Record<string, unknown[]> = { pnj: [juez], misiones: [
    { id: "m2", titulo: "Second", requisitos: { misiones: ["m1"] }, pasos: [paso("dos", "no colon here")] },
    { id: "m1", titulo: "First", requisitos: { misiones: ["m2"] }, pasos: [paso("uno", "The book: press [J].", "It opens"), paso("sin-juez", "Nobody: judges it")] },
    { id: "otra", titulo: "Not a test", pasos: [paso("x", "Walk: there")] }] };
  const lista = pruebasGuiadas((c) => (mundo[c] ?? []).map((m, n) => ({ fichero: `${n}.json`, texto: JSON.stringify(m) })));
  assert.deepEqual(lista, [
    { clave: "uno", bloque: "First", nombre: "The book", hacer: "Press [J].", fijate: "It opens" },
    { clave: "dos", bloque: "Second", nombre: "", hacer: "No colon here", fijate: "" }]);
  assert.deepEqual(pruebasGuiadas(() => []), [], "the engine brings none");
});

test("GET /qa/pruebas exists only where the server allows QA", async () => {
  for (const [qa, estado] of [[true, 200], [false, 404]] as const) {
    const srv = await startServer({ port: 0, host: "127.0.0.1", statsMs: 60_000, sampleMs: 50, qa, log: () => {} });
    try {
      const r = await fetch(`http://127.0.0.1:${srv.port}/qa/pruebas`);
      assert.equal(r.status, estado); const cuerpo = await r.text();
      if (qa) assert.deepEqual(JSON.parse(cuerpo), { pruebas: [] });
    } finally { await srv.close(); }
  }
});

test("touch guidance keeps the tour order and leaves unavailable actions for the tester to skip", () => {
  const steps = ["ui2-atajo", "ui2-tecla", "ui2-mover", "ui2-deshacer", "other-mover"].map(P);
  const touch = steps.map(p => phoneStep(p, 390));
  assert.deepEqual(touch.map(p => p.clave), steps.map(p => p.clave));
  assert.match(touch[0]!.hacer, /menu/);
  for (const p of touch.slice(1, 4)) assert.match(p.hacer, /Skip/);
  assert.equal(phoneStep(steps[2]!, 1280), steps[2]);
  assert.equal(touch[4], steps[4]);
});

test("it always says whether it records, and warns before the click that starts it", () => {
  const t = (...a: Parameters<typeof textoGrabacion>): string => textoGrabacion(...a);
  assert.equal(t("grabando", "sin-micro", "cerrado"), "Recording for the QA");
  assert.equal(t("espera", "sin-micro", "cerrado", true), "Any press records", "a key starts it too, not only a click");
  for (const f of ["espera", "pausa", "apagada", "fin"] as const) {
    assert.equal(t(f, "bloqueado", "cerrado"), "Not recording", f);
    for (const voice of ["oyendo", "abierto"] as const) assert.equal(t(f, "bloqueado", voice), "QA off · Voice on", f);
  }
  assert.equal(t("pausa", "sin-micro", "bloqueado"), "Microphone blocked");
  assert.equal(t("grabando", "sin-micro", "grabando"), "Recording for QA and AI");
  assert.equal(t("sin-micro", "bloqueado", "cerrado"), "Microphone blocked", "what stops it, in the microphone's own words");
  assert.equal(t("sin-micro", "sin-micro", "cerrado"), "No microphone");
  assert.equal(t("pausa", "sin-micro", "grabando"), "Recording for the AI", "a clip for an AI is never hidden");
});
