// The book's «Acciones» (apps/plaza/libro-acciones-datos.ts, libro-acciones-barra.ts): the list read from the page's own registry of actions, one short
// line each, and the way to put one on the bar. Only the logic is covered here; the drawing and the drag are checked on the page (tools/e2e-piernas/libro-acciones.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { ClientRuntime, DESCRIPCION_ACCION_MAX } from "../packages/feature/src/index.ts";
import type { Action, Catalog } from "../packages/feature/src/index.ts";
import partes from "../features/cliente.ts";
import { pathsIcono } from "../apps/plaza/iconos.ts";
import { nombreTecla, crearTeclas } from "../apps/plaza/teclas.ts";
import { esIdDeHabilidad } from "../features/lucha/habilidades.ts";
import { cargaDeAccion, construirAcciones, ICONO_DE_ACCION, ICONO_POR_DEFECTO, lineaDe, MIME_ACCION, teclaDe, textoDeCarga } from "../apps/plaza/libro-acciones-datos.ts";
import type { EntradaAcciones } from "../apps/plaza/libro-acciones-datos.ts";
import { ATR_FILA, ATR_HUECO, huecoDeElemento, huecoDeTecla, numeroDeHueco, ponerEnLaBarra } from "../apps/plaza/libro-acciones-barra.ts";

/** The page's real registry: every client part of the engine set up on a runtime (what `session.features.actions()` holds). */
const registro = (): readonly Action[] => new ClientRuntime(partes, { send() {}, self: () => 1 }).actions();
const idiomas = ["en", "es"] as const;

test("every action the pieces register carries a one-line description in both languages, within the limit", () => {
  const todas = registro();
  assert.ok(todas.length >= 15, `the engine registers its actions (${todas.length})`);
  try {
    for (const lang of idiomas) {
      fijarIdioma(lang);
      for (const a of todas) {
        const d = a.description;
        assert.ok(typeof d === "string" && d.trim().length > 0, `${a.feature}.${a.id} needs a \`description\` (${lang})`);
        assert.ok(d.length <= DESCRIPCION_ACCION_MAX, `${a.feature}.${a.id} description is ${d.length} characters (${lang}): ${d}`);
        assert.ok(!/\n/.test(d), `${a.feature}.${a.id} description is one line`);
      }
    }
  } finally { fijarIdioma("en"); }
});

test("the registry has the actions the tester named: hit, fly, dash, wave, dance, drop", () => {
  const ids = new Set(registro().map((a) => a.id));
  for (const id of ["golpear", "despegar", "impulso", "saludar", "bailar", "soltar"]) assert.ok(ids.has(id), `action ${id} is registered`);
});

const entrada = (acciones: readonly Action[], o: Partial<EntradaAcciones> = {}): EntradaAcciones => {
  const t = crearTeclas(null);
  return { acciones, catalogo: null, apagada: () => false, etiqueta: (id) => t.etiqueta(id), nombreTecla, ...o };
};
const catalogoDe = (...ids: string[]): Pick<Catalog, "features"> => ({ features: ids.map((id) => ({ id, version: 1, describe: "", level: "base", state: null, events: [], intents: [] })) });

test("the list is the registry itself: one entry per action id, with name, icon, key and the declared line", () => {
  fijarIdioma("es");
  try {
    const todas = registro();
    const lista = construirAcciones(entrada(todas));
    assert.equal(lista.length, new Set(todas.filter((a) => !esIdDeHabilidad(a.id)).map((a) => a.id)).size, "one entry per action id (the kit's abilities have their own page: «Spells»)");
    const dash = lista.find((x) => x.id === "impulso")!;
    assert.equal(dash.nombre, "Impulso");
    assert.equal(dash.tecla, "T");
    assert.equal(dash.icono, "lightning");
    assert.match(dash.descripcion, /^Te desplazas \d+ m/);
    const baila = lista.find((x) => x.id === "bailar")!;
    assert.equal(baila.tecla, "H");
    assert.equal(baila.descripcion, "Bailas hasta que echas a andar");
    for (const x of lista) assert.ok(x.descripcion.length > 0 && x.descripcion.length <= DESCRIPCION_ACCION_MAX, x.id);
    // a rebound key shows as rebound
    const t = crearTeclas({ leer: () => JSON.stringify({ v: 1, suyas: { bailar: "KeyZ" } }), escribir: () => {} });
    assert.equal(construirAcciones(entrada(todas, { etiqueta: (id) => t.etiqueta(id) })).find((x) => x.id === "bailar")!.tecla, "Z");
  } finally { fijarIdioma("en"); }
});

test("two pieces that share an action id are one entry, spoken for by the one with a key (the staff's and the floor things' «soltar»)", () => {
  fijarIdioma("es");
  try {
    const lista = construirAcciones(entrada(registro()));
    const soltar = lista.filter((x) => x.id === "soltar");
    assert.equal(soltar.length, 1);
    assert.equal(soltar[0].nombre, "Soltar");
    assert.equal(soltar[0].feature, "cogibles");
    assert.equal(soltar[0].tecla, "Q");
  } finally { fijarIdioma("en"); }
});

test("only actions whose piece is on appear: not in the server's catalog, or switched off by the world", () => {
  const todas = registro();
  const sin = construirAcciones(entrada(todas, { catalogo: catalogoDe("gestos", "jetpack", "trepar", "lucha"), apagada: (p) => p === "trepar" })).map((x) => x.id);
  assert.ok(sin.includes("saludar") && sin.includes("despegar") && sin.includes("golpear"));
  assert.ok(!sin.includes("trepar"), "a switched-off piece is left out");
  assert.ok(!sin.includes("impulso") && !sin.includes("recoger"), "a piece the server does not run is left out");
  // before the catalog arrives nothing is left out for that
  assert.ok(construirAcciones(entrada(todas)).some((x) => x.id === "impulso"));
});

test("the line falls back to the first sentence of `describe`, cut to the limit, then to the name", () => {
  assert.equal(lineaDe({ label: "X", description: "Short one" }), "Short one");
  assert.equal(lineaDe({ label: "X", describe: "Wave at whoever is near (G)" }), "Wave at whoever is near");
  assert.equal(lineaDe({ label: "X", describe: "Do a thing that is a bit longer. Then more things that go on." }), "Do a thing that is a bit longer");
  const largo = lineaDe({ label: "X", describe: "a".repeat(200) });
  assert.equal(largo.length, DESCRIPCION_ACCION_MAX);
  assert.ok(largo.endsWith("…"));
  assert.equal(lineaDe({ label: "Nombre" }), "Nombre");
});

test("the key of an action: the key table's first (the reel button wears the main action's key), else its own", () => {
  const t = crearTeclas(null);
  assert.equal(teclaDe({ id: "impulso" }, (id) => t.etiqueta(id), nombreTecla), "T");
  assert.equal(teclaDe({ id: "recoger", key: "KeyE" }, (id) => t.etiqueta(id), nombreTecla), "E");
  assert.equal(teclaDe({ id: "otra", key: "KeyJ" }, (id) => t.etiqueta(id), nombreTecla), "J");
  assert.equal(teclaDe({ id: "otra" }, (id) => t.etiqueta(id), nombreTecla), "");
});

test("every icon the list can name exists in the house set", () => {
  for (const n of [...Object.values(ICONO_DE_ACCION), ICONO_POR_DEFECTO]) assert.ok(pathsIcono(n), `icon ${n}`);
});

test("the drag payload is the shared contract's: a mime and a JSON string with the kind and the id", () => {
  assert.equal(MIME_ACCION, "application/x-numinia-accion");
  assert.deepEqual(JSON.parse(textoDeCarga(cargaDeAccion("impulso"))), { tipo: "accion", id: "impulso" });
});

test("slots: the number a person reads, the digit key, and the slot under a point from the bar's marks", () => {
  assert.deepEqual([0, 2, 8, 9].map(numeroDeHueco), ["1", "3", "9", "0"]);
  assert.deepEqual(["1", "9", "0", "a", "10"].map(huecoDeTecla), [0, 8, 9, -1, -1]);
  const marca = (attrs: Record<string, string>) => ({ closest: () => ({ getAttribute: (n: string) => attrs[n] ?? null }) });
  assert.deepEqual(huecoDeElemento(marca({ [ATR_HUECO]: "2", [ATR_FILA]: "1" })), { fila: 1, hueco: 2 });
  assert.deepEqual(huecoDeElemento(marca({ [ATR_HUECO]: "4" })), { fila: 0, hueco: 4 });
  assert.equal(huecoDeElemento(marca({ [ATR_HUECO]: "x" })), null);
  assert.equal(huecoDeElemento({ closest: () => null }), null);
  assert.equal(huecoDeElemento(null), null);
});

test("putting an action on a slot asks the bar once with the contract's arguments and says the answer; a build without the bar says so", async () => {
  fijarIdioma("en");
  const pedidos: unknown[][] = [];
  const barra = { soltarEnHueco: (...a: unknown[]) => { pedidos.push(a); return { ok: true as const }; } };
  const hecho = await ponerEnLaBarra("Dash", 0, 2, "impulso", async () => barra as never);
  assert.deepEqual(pedidos, [[0, 2, { tipo: "accion", id: "impulso" }]]);
  assert.deepEqual(hecho, { ok: true, texto: "Dash is on slot 3." });
  assert.equal((await ponerEnLaBarra("Dash", 1, 9, "impulso", async () => barra as never)).texto, "Dash is on slot 0, row 2.");
  const no = await ponerEnLaBarra("Dash", 0, 0, "impulso", async () => ({ soltarEnHueco: () => ({ ok: false as const, why: "slot taken by the jetpack" }) }));
  assert.deepEqual(no, { ok: false, texto: "slot taken by the jetpack" });
  assert.equal((await ponerEnLaBarra("Dash", 0, 0, "impulso", async () => null)).ok, false);
  assert.equal((await ponerEnLaBarra("Dash", 0, 0, "impulso", async () => { throw new Error("chunk failed"); })).ok, false);
  assert.equal((await ponerEnLaBarra("Dash", 0, 0, "impulso", async () => ({ soltarEnHueco: () => { throw new Error("boom"); } }))).ok, false);
});

test("the bar's slot buttons carry the marks the book's finger drop reads off the element under the finger", () => {
  // `huecoDeElemento` looks for `[data-barra-hueco]` (and `data-barra-fila`): a slot without them answers «drop it on a slot» to a finger that is right on it
  const clave = (atr: string): string => atr.replace(/^data-/, "").replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  const barra = readFileSync(new URL("../apps/plaza/barra-huecos.ts", import.meta.url), "utf8");
  assert.equal(clave(ATR_FILA), "barraFila");
  assert.equal(clave(ATR_HUECO), "barraHueco");
  assert.match(barra, new RegExp(`b\\.dataset\\.${clave(ATR_FILA)} = String\\(f\\)`), "each slot button carries its row");
  assert.match(barra, new RegExp(`b\\.dataset\\.${clave(ATR_HUECO)} = String\\(h\\)`), "each slot button carries its slot");
});
