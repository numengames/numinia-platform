// «Conjuros» (apps/plaza/libro-conjuros-datos.ts) and its neighbours in the book: the kit's three abilities are actions of their own (`habilidad-1…3`),
// listed on the «Spells» page and not on «Actions»; «Throw» is on «Actions» under its own name; no two entries share an id; the standing-up of a seat and
// the lifting of a companion are two entries; the default bar gives a fighting world's abilities slots 1–3. Logic only: the drawing is the leg `libro-conjuros`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fijarIdioma } from "../packages/feature/src/idioma.ts";
import { ClientRuntime } from "../packages/feature/src/index.ts";
import type { Action, Catalog } from "../packages/feature/src/index.ts";
import partes from "../features/cliente.ts";
import { HABILIDADES, ECLIPSE, claveDeId, esIdDeHabilidad, idDeHabilidad } from "../features/lucha/habilidades.ts";
import { nombreTecla, crearTeclas } from "../apps/plaza/teclas.ts";
import { construirAcciones, construirTodas, ICONO_DE_ACCION } from "../apps/plaza/libro-acciones-datos.ts";
import type { EntradaAcciones } from "../apps/plaza/libro-acciones-datos.ts";
import { construirConjuros, datosDeHabilidad } from "../apps/plaza/libro-conjuros-datos.ts";
import { porDefecto } from "../apps/plaza/barra-huecos.ts";
import { pathsIcono } from "../apps/plaza/iconos.ts";

const registro = (): readonly Action[] => new ClientRuntime(partes, { send() {}, self: () => 1 }).actions();
const entrada = (acciones: readonly Action[], o: Partial<EntradaAcciones> = {}): EntradaAcciones => {
  const t = crearTeclas(null);
  return { acciones, catalogo: null, apagada: () => false, etiqueta: (id) => t.etiqueta(id), nombreTecla, ...o };
};
const catalogoDe = (...ids: string[]): Pick<Catalog, "features"> => ({ features: ids.map((id) => ({ id, version: 1, describe: "", level: "base", state: null, events: [], intents: [] })) });

test("the kit's ids map both ways: habilidad-1…3 ↔ the kit's keys, nothing else is an ability", () => {
  assert.deepEqual(HABILIDADES.map(idDeHabilidad), ["habilidad-1", "habilidad-2", "habilidad-3"]);
  for (const k of HABILIDADES) assert.equal(claveDeId(idDeHabilidad(k)), k);
  for (const malo of ["habilidad-0", "habilidad-4", "habilidad", "golpear", "habilidad-10", ""]) assert.equal(esIdDeHabilidad(malo), false, malo);
});

test("the registry carries the three abilities as actions (a cooldown to shade, off until the page hears of fighting) and they have icons that exist", () => {
  const acts = registro();
  for (const k of HABILIDADES) {
    const a = acts.find((x) => x.id === idDeHabilidad(k));
    assert.ok(a, `${k} is registered`);
    assert.equal(a!.feature, "lucha");
    assert.equal(typeof a!.restante, "function");
    assert.equal(a!.restante!(), 0, "nothing cooling at the start");
    assert.equal(a!.disponible?.(), false, "not offered before the page hears of fighting");
    assert.ok(pathsIcono(ICONO_DE_ACCION[a!.id]).length > 0, `icon of ${a!.id}`);
  }
});

test("«Spells» lists exactly the kit, in kit order, with its facts; «Actions» lists none of them", () => {
  const acts = registro();
  for (const lang of ["en", "es"] as const) {
    fijarIdioma(lang);
    const c = construirConjuros(entrada(acts));
    assert.deepEqual(c.map((x) => x.id), HABILIDADES.map(idDeHabilidad));
    assert.deepEqual(c.map((x) => x.nombre), HABILIDADES.map((k) => ECLIPSE[k].nombre));
    for (const x of c) { assert.ok(x.descripcion.length > 0 && x.descripcion.length <= 70, x.descripcion); assert.ok(x.datos && x.datos.includes(String(ECLIPSE[claveDeId(x.id)!].enfriamiento)), `${x.id}: ${x.datos}`); }
    assert.ok(c[0].datos!.includes(lang === "es" ? "da 12 de Carga" : "gives 12 Charge"), c[0].datos);
    assert.ok(c[1].datos!.includes(lang === "es" ? "cuesta 30 de Carga" : "costs 30 Charge"), c[1].datos);
    assert.ok(!construirAcciones(entrada(acts)).some((x) => esIdDeHabilidad(x.id)), "none of them on Actions");
    assert.ok(construirTodas(entrada(acts)).filter((x) => esIdDeHabilidad(x.id)).length === 3, "the bar still knows them");
    assert.equal(datosDeHabilidad("no-existe"), "");
  }
  fijarIdioma("en");
});

test("«Spells» is empty in a world without fighting (the piece not in the catalog, or its switch off)", () => {
  const acts = registro();
  assert.equal(construirConjuros(entrada(acts, { catalogo: catalogoDe("bailar", "gestos") })).length, 0);
  assert.equal(construirConjuros(entrada(acts, { catalogo: catalogoDe("lucha"), apagada: (p) => p === "lucha" })).length, 0);
  assert.equal(construirConjuros(entrada(acts, { catalogo: catalogoDe("lucha") })).length, 3);
});

test("the Book's action ids are unique, and «stand up» and «lift a companion» are two different entries", () => {
  const acts = registro();
  for (const lang of ["en", "es"] as const) {
    fijarIdioma(lang);
    const l = construirAcciones(entrada(acts));
    assert.equal(new Set(l.map((x) => x.id)).size, l.length, "no id twice");
    assert.equal(new Set(l.map((x) => x.nombre)).size, l.length, `no name twice (${lang}): ${l.map((x) => x.nombre).join(", ")}`);
    const sentado = l.find((x) => x.id === "levantarse"), caido = l.find((x) => x.id === "levantar");
    assert.ok(sentado && caido, "both are listed");
    assert.equal(sentado!.feature, "asiento");
    assert.equal(caido!.feature, "derribado");
  }
  // only these ids may be registered by more than one piece (the Book speaks for them once, as one entry)
  const veces = new Map<string, Set<string>>();
  for (const a of acts) veces.set(a.id, (veces.get(a.id) ?? new Set()).add(a.feature));
  const compartidos = [...veces].filter(([, f]) => f.size > 1).map(([id]) => id).sort();
  assert.deepEqual(compartidos, ["soltar"], "an id shared by two pieces is one Book entry: say so here when it is meant");
});

test("«Throw» is on the Actions page, named so in both languages (the Spanish one «Tirar»)", () => {
  const acts = registro();
  fijarIdioma("es");
  assert.equal(construirAcciones(entrada(acts)).find((x) => x.id === "lanzar")?.nombre, "Tirar");
  fijarIdioma("en");
  assert.equal(construirAcciones(entrada(acts)).find((x) => x.id === "lanzar")?.nombre, "Throw");
});

test("default bar: in a fighting world the abilities take slots 1–3; before, nothing changes", () => {
  const acc = (feature: string, id: string, disponible?: () => boolean) => ({ feature, id, label: id, run() {}, ...(disponible ? { disponible } : {}) });
  const sin = [acc("bailar", "bailar"), acc("lucha", "habilidad-1", () => false), acc("lucha", "habilidad-2", () => false), acc("soltar", "soltar")];
  assert.deepEqual(porDefecto(sin, 10, false).slice(0, 3), ["a:bailar", "a:soltar", ""], "no fighting: the abilities are not on the default bar");
  const con = [acc("bailar", "bailar"), acc("lucha", "habilidad-1", () => true), acc("lucha", "habilidad-2", () => true), acc("lucha", "habilidad-3", () => true), acc("soltar", "soltar")];
  assert.deepEqual(porDefecto(con, 10, false).slice(0, 5), ["a:habilidad-1", "a:habilidad-2", "a:habilidad-3", "a:bailar", "a:soltar"]);
  assert.deepEqual(porDefecto(con, 5, true).slice(0, 5), ["a:habilidad-1", "a:habilidad-2", "a:habilidad-3", "a:bailar", "a:soltar"]);
});
