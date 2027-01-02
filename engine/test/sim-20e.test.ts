// The tests of an episode are the ones the world declares for its adventure; only those without evidence are «not done».
import { test } from "node:test";
import assert from "node:assert/strict";
import { listaDePruebas } from "../packages/server/src/qa-lista.ts";
import { pruebasDeclaradas } from "../features/misiones/pruebas-declaradas.ts";
import { crearEpisodios, crearRegistro } from "../apps/plaza/informe-episodios.ts";
import { armar, armarEpisodio } from "../apps/plaza/informe-armar.ts";
import { secciones } from "../apps/plaza/informe-html.ts";
import { veredictosHumanos } from "../apps/plaza/informe-director-aventuras.ts";
import type { Jugador } from "../apps/plaza/informe-director-aventuras.ts";
import { crearInformes } from "../features/misiones/informes.ts";
import { fijarIdioma } from "../packages/client/src/idioma.ts";
import type { MisionVista, PasoVista } from "../features/misiones/client.ts";

const option = (mision: string, prueba: string) => ({ texto: "ok", accion: { tipo: "avanzar_paso", mision }, qa: { prueba, veredicto: "pasa" } });
const asker = { id: "asker", dialogo: { nodos: { x: { texto: "?", opciones: [option("m", "one"), option("m", "two"), { texto: "skip", accion: { tipo: "avanzar_paso", mision: "m" } }] } } } };
const step = (n: number, hecho: boolean): PasoVista => ({ n, texto: `step ${n}`, tipo: "habla_con", hecho, x: 0, z: 0, donde: "", que: "asker", grupo: "", espera: 0, listoEn: 0, accion: "", senala: "" });
const quest = (done: number, estado: MisionVista["estado"] = "activa"): MisionVista =>
  ({ id: "m", titulo: "M", descripcion: "", estado, paso: done, pasos: 2, seguida: false, recompensa: "", pruebas: ["one", "two"], lista: [step(0, done > 0), step(1, done > 1)] });
const t = (s: number) => `2026-01-01T10:00:${String(s).padStart(2, "0")}.000Z`;

test("the selection is what the world declares, as the QA list reads it", () => {
  const declared = pruebasDeclaradas({ pnjs: new Map([["asker", asker]]), cosas: new Map() } as never, "m");
  const list = listaDePruebas((folder) => (folder === "pnj" ? [{ fichero: "pnj/asker.json", texto: JSON.stringify(asker) }] : []));
  assert.deepEqual(declared, ["one", "two"]);
  assert.deepEqual([...list.claves], declared);
  assert.deepEqual(pruebasDeclaradas({ pnjs: new Map(), cosas: new Map() }, "m"), []);
});

test("only selected tests without evidence are «not done»; nothing is taken from another attempt", () => {
  const e = crearEpisodios();
  e.observar([quest(0)], null, t(0));
  e.observar([quest(2, "hecha")], null, t(5));
  e.observar([quest(0)], null, t(10));
  e.observar([quest(2, "hecha")], null, t(15));
  const [first, second] = e.lista();
  const answers = [{ utc: t(1), persona: "p", pregunta: "q", respuesta: "a", prueba: "one", veredicto: "en_parte", aventura: "m", intento: 1 }];
  assert.deepEqual(armarEpisodio(first!, answers, t(20)).pruebas, [{ id: "one", veredicto: "en_parte" }, { id: "two", veredicto: "no_realizada" }]);
  assert.deepEqual(armarEpisodio(second!, answers, t(20)).pruebas, [{ id: "one", veredicto: "no_realizada" }, { id: "two", veredicto: "no_realizada" }]);
  assert.deepEqual(armar([quest(2, "hecha")], [], [], t(20)).pruebas, [], "no selection given, nothing invented");
  const late = crearEpisodios();
  late.observar([quest(1)], null, t(0));
  late.observar([quest(2, "hecha")], null, t(5));
  assert.deepEqual(armarEpisodio(late.lista()[0]!, [], t(20)).pruebas, [], "an attempt not seen from its start");
});

test("an unattributed verdict is not «not done», and help is only what was asked for", () => {
  let book: readonly MisionVista[] = [], seen: any;
  const r = crearRegistro({ libro: () => book, catalogo: () => [] }, () => {});
  r.anotar(["ayuda", "m", "M", t(0)]);
  book = [quest(0)];
  r.anotar(["libro", book, { mision: "m", paso: 0 }, t(1)]);
  r.anotar(["prueba", "two", "pasa"]); // no answer waits for it
  book = [quest(2, "hecha")];
  r.anotar(["libro", book, null, t(9)]);
  const g = globalThis as any;
  const before = [g.document, URL.createObjectURL];
  g.document = { createElement: () => ({ click() {}, remove() {} }), body: { append() {} } };
  URL.createObjectURL = (b: Blob) => { seen = b; return "blob:x"; };
  return (async () => {
    try {
      r.descargar(0);
      await import("../apps/plaza/informe-html.ts");
      await new Promise((done) => setImmediate(done));
      const page: string = await seen.text();
      const report = JSON.parse(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/.exec(page)![1]!);
      assert.deepEqual(report.pruebas, [{ id: "one", veredicto: "no_realizada" }]);
      assert.deepEqual(report.ayuda, [{ aventura: "M", utc: t(0) }]);
      assert.deepEqual(report.aventuras[0].pasos_practicados, [1]);
      for (const [lang, help, practice] of [["en", "Help you asked for", "practice, not help"], ["es", "Ayuda que pidió", "práctica, no ayuda"]] as const) {
        fijarIdioma(lang);
        const text = JSON.stringify(secciones(report));
        assert.ok(text.includes(help) && text.includes(practice), lang);
      }
      assert.deepEqual(armar(book, [], [], t(20)).ayuda, [], "practice alone is not help");
    } finally { fijarIdioma("en"); [g.document, URL.createObjectURL] = before; }
  })();
});

test("the director sees «not done» only for those a test was selected for", () => {
  const A = { misiones: new Map([["m", { id: "m", titulo: "M", pasos: [{ id: "one", texto: "a" }, { id: "two", texto: "b" }], requisitos: { misiones: [] } }]]), pnjs: new Map([["asker", asker]]), cosas: new Map(), dadores: new Map() } as never;
  const progress = { activas: { m: { paso: 0, hechos: [], tiene: [] } }, hechas: [] } as never;
  const reports = crearInformes();
  reports.libro("g:ann", "Ann", progress, A, "not started", 0);
  reports.respuesta("g:ann", "Ann", { utc: t(1), persona: "p", pregunta: "q", respuesta: "a", prueba: "one", veredicto: "no_pasa" }, "m");
  reports.respuesta("g:bo", "Bo", { utc: t(1), persona: "p", pregunta: "q", respuesta: "a" });
  const players = JSON.parse(reports.trozos(t(9)).join("")).jugadores as Jugador[];
  assert.deepEqual(veredictosHumanos(players).map((p) => [p.prueba, p.participantes.map((x) => x.veredicto)]),
    [["one", ["no_pasa", null]], ["two", ["no_realizada", null]]]);
});
