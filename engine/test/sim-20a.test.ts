// The player's report: one episode per attempt, answers kept with their adventure, four verdicts, inert HTML.
import { test } from "node:test";
import assert from "node:assert/strict";
import { crearEpisodios } from "../apps/plaza/informe-episodios.ts";
import { armarEpisodio } from "../apps/plaza/informe-armar.ts";
import { crearInforme, informeJugador } from "../apps/plaza/informe.ts";
import type { Respuesta } from "../apps/plaza/informe.ts";
import { html } from "../apps/plaza/informe-html.ts";
import type { MisionVista, PasoVista } from "../features/misiones/client.ts";

const paso = (n: number, hecho: boolean, que = ""): PasoVista => ({ n, texto: `step ${n}`, tipo: "habla_con", hecho, x: 0, z: 0, donde: "", que, grupo: "", espera: 0, listoEn: 0, accion: "", senala: "" });
const mision = (id: string, hechos: number, estado: MisionVista["estado"] = "activa"): MisionVista =>
  ({ id, titulo: id.toUpperCase(), descripcion: "", estado, paso: hechos, pasos: 2, seguida: false, recompensa: "", lista: [paso(0, hechos > 0), paso(1, hechos > 1)] });
const t = (s: number) => `2026-01-01T10:00:${String(s).padStart(2, "0")}.000Z`;

test("each attempt is its own episode and earlier ones are kept", () => {
  const e = crearEpisodios();
  e.observar([mision("a", 0)], null, t(0));
  e.observar([mision("a", 1)], { mision: "a", paso: 1 }, t(5));
  e.observar([{ ...mision("a", 1), lista: [] }], null, t(6)); // half-arrived book
  assert.equal(e.observar([mision("a", 2, "hecha")], null, t(9)).length, 1);
  e.observar([mision("a", 0)], null, t(20));
  e.abandono("a");
  assert.equal(e.observar([], null, t(25))[0]!.estado, "abandonada");
  const [uno, dos] = e.lista();
  assert.deepEqual([uno!.intento, uno!.estado, dos!.intento, dos!.estado], [1, "hecha", 2, "abandonada"]);

  const respuestas: Respuesta[] = [
    { utc: t(3), persona: "p", pregunta: "q", respuesta: "mine", prueba: "T1", veredicto: "en_parte", aventura: "a", intento: 1 },
    { utc: t(3), persona: "p", pregunta: "q", respuesta: "other", prueba: "T9", veredicto: "pasa", aventura: "b", intento: 1 },
    { utc: t(22), persona: "p", pregunta: "q", respuesta: "again", aventura: "a", intento: 2 },
  ];
  const primero = armarEpisodio(uno!, respuestas, t(30)), segundo = armarEpisodio(dos!, respuestas, t(30));
  assert.deepEqual(primero.respuestas.map((r) => r.respuesta), ["mine"]);
  assert.deepEqual(primero.pruebas, [{ id: "T1", veredicto: "en_parte" }]);
  assert.equal(primero.aventuras[0]!.duracion_observada_s, 9);
  assert.deepEqual(primero.aventuras[0]!.pasos_practicados, [2]);
  assert.equal(primero.aventuras[0]!.pasos_detalle![0]!.hecho_utc, t(5));
  assert.deepEqual(segundo.pruebas, []); // nothing is inferred from the first attempt
  assert.equal(segundo.pendientes.length, 2);
});

test("a streamed completion reports the last action once, never a restored step or a page claim", () => {
  const tracker = crearEpisodios();
  const quest = mision("a", 1);
  quest.lista = quest.lista.map(s => ({ ...s, tipo: "hace", accion: "pulsa_boton" }));
  tracker.observar([quest], null, t(1));
  tracker.ayuda("a", { aventura: "A", utc: t(2), hint: { step: 1, level: 1 } });
  tracker.observar([{ ...mision("a", 2, "hecha"), lista: [] }], null, t(3));
  const complete = { ...mision("a", 2, "hecha"), lista: quest.lista.map(s => ({ ...s, hecho: true })) };
  tracker.observar([complete], null, t(4));
  assert.deepEqual(armarEpisodio(tracker.lista()[0]!, [], t(5)).discoveries,
    [{ id: "a", title: "A", attempt: 1, step: 1, mode: "assisted", utc: t(3) }]);
  const page = crearEpisodios();
  quest.lista[1]!.accion = "abre_cable";
  page.observar([quest], null, t(1));
  page.observar([{ ...complete, lista: [] }], null, t(2));
  assert.equal(armarEpisodio(page.lista()[0]!, [], t(3)).discoveries, undefined);
});

test("a quest already done when first seen makes no episode", () => {
  const e = crearEpisodios();
  e.observar([mision("a", 2, "hecha")], null, t(0));
  assert.equal(e.lista().length, 0);
});

test("answers follow their adventure and closing adds a report to the book", async () => {
  let libro: MisionVista[] = [], charla: any = null;
  const oyentes: ((q: string) => void)[] = [], avisos: string[] = [];
  const fuente = { libro: () => libro, catalogo: () => [], dialogo: () => charla, elegir: () => ({ ok: true }), alPrueba: () => {},
    alCambiar: (fn: (q: string) => void) => oyentes.push(fn), abandonar: () => ({ ok: true }) };
  crearInforme(fuente, (x) => avisos.push(x));
  const cambia = (l: MisionVista[]) => { libro = l; for (const f of oyentes) f("libro"); };
  const conPnj = (id: string, pnj: string) => ({ ...mision(id, 0), lista: [paso(0, false, pnj), paso(1, false)] });
  cambia([conPnj("a", "ann"), conPnj("b", "bob")]);
  await import("../apps/plaza/informe-episodios.ts");
  await new Promise((r) => setImmediate(r));
  charla = { pnj: "ann", nombre: "Ann", texto: "?", opciones: ["yes"] };
  (fuente.elegir as (n: number) => unknown)(1);
  cambia([mision("a", 2, "hecha"), conPnj("b", "bob")]);
  assert.equal(avisos.length, 1);
  assert.deepEqual(informeJugador.actual!.cerrados().map((c) => [c.titulo, c.intento, c.estado]), [["A", 1, "hecha"]]);
  let bajado: Blob | undefined;
  const g = globalThis as any, antes = { document: g.document, crear: URL.createObjectURL, soltar: URL.revokeObjectURL, timeout: g.setTimeout };
  g.document = { createElement: () => ({ click() {}, remove() {} }), body: { append() {} } };
  URL.createObjectURL = (b: Blob) => { bajado = b; return "blob:t"; }; URL.revokeObjectURL = () => {}; g.setTimeout = () => 0;
  try {
    informeJugador.actual!.descargar(informeJugador.actual!.cerrados()[0]!.clave);
    await import("../apps/plaza/informe-html.ts");
    await new Promise((r) => setImmediate(r));
  } finally { g.document = antes.document; URL.createObjectURL = antes.crear; URL.revokeObjectURL = antes.soltar; g.setTimeout = antes.timeout; }
  const page = await bajado!.text();
  assert.match(page, /Ann: \? → yes/);
  assert.match(page, /"aventura": "a",\s+"intento": 1/);
});

test("the player's page is inert, bilingual-ready and says completing is not passing", () => {
  const e = crearEpisodios();
  e.observar([{ ...mision("a", 0), titulo: "</script><img src=x>" }], null, t(0));
  const page = html(armarEpisodio(e.lista()[0]!, [], t(1)));
  assert.ok(!page.includes("<img") && !page.includes("http://") && !page.includes("https://"));
  assert.equal(page.match(/<script\b/g)!.length, 2);
  assert.match(page, /Tests without one are not failed/);
});

/** The tracker on its own, so a test plays exactly what the page heard. */
async function registro() {
  const { crearRegistro } = await import("../apps/plaza/informe-episodios.ts");
  return crearRegistro({ libro: () => [], catalogo: () => [] }, () => {});
}
/** Run `bajar` with a stand-in document and return the downloaded page. */
async function bajada(bajar: () => void): Promise<string> {
  let blob: Blob | undefined;
  const g = globalThis as any, antes = { document: g.document, crear: URL.createObjectURL, soltar: URL.revokeObjectURL, timeout: g.setTimeout };
  g.document = { createElement: () => ({ click() {}, remove() {} }), body: { append() {} } };
  URL.createObjectURL = (b: Blob) => { blob = b; return "blob:t"; }; URL.revokeObjectURL = () => {}; g.setTimeout = () => 0;
  try {
    bajar();
    await import("../apps/plaza/informe-html.ts");
    await new Promise((r) => setImmediate(r));
  } finally { g.document = antes.document; URL.createObjectURL = antes.crear; URL.revokeObjectURL = antes.soltar; g.setTimeout = antes.timeout; }
  return blob!.text();
}
const talk = (texto: string) => ({ pnj: "ann", nombre: "Ann", oficio: "", texto, opciones: ["yes"], oferta: { mision: "a", titulo: "A", resumen: "", objetivos: [], premios: "" } });

test("attempts that open and close while the tracker loads are not lost", async () => {
  let libro: MisionVista[] = [];
  const oyentes: ((q: string) => void)[] = [], avisos: string[] = [];
  crearInforme({ libro: () => libro, catalogo: () => [], dialogo: () => null, elegir: () => ({ ok: true }), alPrueba: () => {},
    alCambiar: (fn: (q: string) => void) => oyentes.push(fn), abandonar: () => ({ ok: true }) }, (x) => avisos.push(x));
  const cambia = (l: MisionVista[]) => { libro = l; for (const f of oyentes) f("libro"); };
  const viva = mision("a", 0);
  cambia([viva]);
  viva.estado = "hecha"; cambia([viva]); // the book changes the same object in place
  cambia([mision("a", 0)]);
  cambia([mision("a", 2, "hecha")]);
  await import("../apps/plaza/informe-episodios.ts");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(informeJugador.actual!.cerrados().map((c) => [c.intento, c.estado]), [[1, "hecha"], [2, "hecha"]]);
  assert.equal(avisos.length, 2);
});

test("a verdict is tied to an answer only when a single one waits for the server", async () => {
  const r = await registro();
  r.anotar(["elegir", talk("one"), 1, t(1)]);
  r.anotar(["dialogo", false, true]); // the box closed by this page: the verdict is still the first answer's
  r.anotar(["prueba", "T1", "pasa"]);
  r.anotar(["dialogo", true, false]);
  r.anotar(["prueba", "T2", "no_pasa"]); // nothing waiting
  r.anotar(["elegir", talk("two"), 1, t(2)]);
  r.anotar(["elegir", talk("three"), 1, t(3)]);
  r.anotar(["prueba", "T3", "en_parte"]); // two waiting: whose is it?
  const page = await bajada(() => r.descargar());
  const datos = JSON.parse(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/.exec(page)![1]!);
  assert.deepEqual(datos.respuestas.map((x: Respuesta) => [x.pregunta, x.prueba]), [["one", "T1"], ["two", undefined], ["three", undefined]]);
  assert.deepEqual(datos.pruebas.map((x: { id: string }) => x.id), ["T1", "T2", "T3"]);
});

test("a new offer within the same conversation does not feed the closed attempt", async () => {
  const r = await registro();
  r.anotar(["elegir", talk("first"), 1, t(1)]);
  r.anotar(["libro", [mision("a", 0)], null, t(2)]);
  r.anotar(["abandono", "a"]);
  r.anotar(["libro", [], null, t(3)]);
  r.anotar(["elegir", talk("again"), 1, t(4)]);
  r.anotar(["libro", [mision("a", 0)], null, t(5)]);
  const page = await bajada(() => r.descargar(r.cerrados()[0]!.clave));
  assert.match(page, /Ann: first → yes/);
  assert.doesNotMatch(page, /Ann: again/);
});
