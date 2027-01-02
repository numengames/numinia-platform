import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
// A07-M8A: what an AI reads in an English world. Pieces a-d are migrated; the list below can only shrink.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { buildCatalog, type Catalog, type Feature } from "../packages/feature/src/index.ts";
import { catalogoLeido } from "../packages/agent/src/textos.ts";
import { claveDe, pieza } from "../packages/agent/src/textos-node.ts";
import { listarVerbos } from "../packages/agent/src/catalogo-ia.ts";
import TEXTOS from "../packages/agent/src/textos-en.json" with { type: "json" };

/** Folders not migrated yet, one by one: the list can only shrink. */
const SIN_MIGRAR = new Set<string>([]);
const carpetas = readdirSync("features").filter((d) => !SIN_MIGRAR.has(d) && existsSync(`features/${d}/feature.ts`));
const piezas: Feature[] = [];
for (const d of carpetas) for (const f of Object.values(await import(pathToFileURL(`features/${d}/feature.ts`).href))) if (f && typeof f === "object" && "issues" in f) piezas.push(f as Feature);
const es: Catalog = buildCatalog(piezas).catalog;
const CASTELLANO = /[áéíóúñ¿¡]|\b(el|los|las|una|del|que|con|para|está)\b/i;
/** Every human text of a catalog piece, in a fixed order. */
const textos = (c: Catalog["features"][number]): string[] => [
  c.describe,
  ...[...c.intents, ...c.events].flatMap((e) => [e.describe, e.spoken ?? "", e.announce && e.announce !== "silent" ? e.announce.text : "", ...Object.values(e.fields).map((f) => f.describe ?? "")]),
  c.state?.describe ?? "", ...Object.values(c.state?.fields ?? {}).map((f) => f.describe ?? ""),
  c.state?.card?.name ?? "", c.state?.card?.description ?? "", c.state?.card?.interact?.prompt ?? "",
];
const marcas = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
// quoted names of verbs, values and buttons stay as they are
const sinNombres = (s: string) => s.replace(/«[^»]*»|`[^`]*`|“[^”]*”|"[^"]*"/g, "").replace(/\/[\p{L}-]+/gu, "");

test("a migrated piece has its English, with the same {markers}; no Spanish is left in an English world", async () => {
  assert.ok(es.features.length >= 14, String(es.features.length));
  const malos: string[] = [];
  for (const f of es.features) {
    const a = textos(f), b = textos(pieza(f));
    a.forEach((t, i) => {
      if (marcas(t) !== marcas(b[i])) malos.push(`${f.id} markers: ${b[i].slice(0, 60)}`);
      if (/[a-záéíóúñ]/i.test(t.replace(/\{\w+\}/g, "")) && CASTELLANO.test(sinNombres(b[i]))) malos.push(`${f.id} [${CASTELLANO.exec(sinNombres(b[i]))![0]}]: ${b[i].slice(0, 80)}`);
    });
  }
  assert.deepEqual(malos, []);
  // a key of the table names a real piece (one of an unmigrated folder may already have part of its English)
  const ids = new Set<string>();
  for (const d of readdirSync("features").filter((d) => existsSync(`features/${d}/feature.ts`))) for (const f of Object.values(await import(pathToFileURL(`features/${d}/feature.ts`).href))) if (f && typeof f === "object" && "issues" in f) ids.add((f as Feature).id);
  assert.deepEqual(Object.keys(TEXTOS).filter((k) => !ids.has(k.split(".")[0]!)), []);
});

test("a Spanish world's catalog is untouched, and names never change", () => {
  assert.equal(catalogoLeido(es), es);
  const en = catalogoLeido({ ...es, idioma: "en" });
  const nombres = (c: Catalog) => c.features.map((f) => [f.id, ...[...f.intents, ...f.events].map((e) => `${e.name}:${Object.keys(e.fields).join()}:${e.index}`)]);
  assert.deepEqual(nombres(en), nombres(es));
});

test("the verb search finds a verb in either language", () => {
  const permisos = new Map();
  for (const texto of ["roll dice", "tirar dados"]) assert.match(listarVerbos({ ...es, idioma: "en" }, { texto, permisos, construir: false }), /dados\.tirar/, texto);
  assert.match(listarVerbos(es, { texto: "tirar dados", permisos, construir: false }), /tirar los dados/);
});

// If the Spanish of a translated phrase changes, its English must be looked at again: then `node test/textos-ingles.test.ts --huellas`.
const HUELLAS = "test/textos-huellas.json";
test("the Spanish each English was made from has not changed", async () => {
  const hoy: Record<string, string> = {}, vistas = new Set<string>();
  for (const d of readdirSync("features").sort().filter((d) => existsSync(`features/${d}/feature.ts`))) {
    const fs = Object.values(await import(pathToFileURL(`features/${d}/feature.ts`).href)).filter((f) => f && typeof f === "object" && "issues" in f) as Feature[];
    for (const c of buildCatalog(fs).catalog.features) {
      const poner = (clave: string, v: string | undefined) => {
        if (!v) return;
        assert.ok(!vistas.has(clave), `two texts share the key ${clave}`);
        vistas.add(clave);
        if (clave in TEXTOS) hoy[clave] = createHash("sha256").update(v).digest("hex").slice(0, 8);
      };
      const pon = (k: string, v: string | undefined) => poner(`${c.id}.${k}`, v);
      pon("describe", c.describe);
      for (const e of [...c.intents, ...c.events]) {
        const base = claveDe(c, e);
        poner(`${base}.describe`, e.describe); poner(`${base}.spoken`, e.spoken); if (e.announce && e.announce !== "silent") poner(`${base}.announce`, e.announce.text);
        for (const [n, x] of Object.entries(e.fields)) poner(`${base}.f.${n}`, x.describe);
      }
      pon("state", c.state?.describe); pon("card.name", c.state?.card?.name); pon("card.description", c.state?.card?.description); pon("card.prompt", c.state?.card?.interact?.prompt);
      for (const [n, x] of Object.entries(c.state?.fields ?? {})) pon(`statef.${n}`, x.describe);
    }
  }
  if (process.argv.includes("--huellas")) writeFileSync(HUELLAS, JSON.stringify(hoy, null, 1) + "\n");
  const antes = JSON.parse(readFileSync(HUELLAS, "utf8")) as Record<string, string>;
  assert.deepEqual([...new Set([...Object.keys(antes), ...Object.keys(hoy)])].filter((k) => antes[k] !== hoy[k]), []);
});

test("an intent and an event of the same name each have their own English and fingerprint", () => {
  const huellas = JSON.parse(readFileSync("test/textos-huellas.json", "utf8")) as Record<string, string>;
  const EN = TEXTOS as Record<string, string>;
  const pares: string[] = [];
  for (const f of es.features) for (const i of f.intents) for (const e of f.events.filter((e) => e.name === i.name)) {
    pares.push(`${f.id}.${i.name}`);
    const t = pieza(f);
    for (const [msg, leido] of [[i, t.intents[f.intents.indexOf(i)]!], [e, t.events[f.events.indexOf(e)]!]] as const) {
      const clave = `${claveDe(f, msg)}.describe`;
      assert.equal(leido.describe, EN[clave], clave);
      assert.equal(huellas[clave], createHash("sha256").update(msg.describe).digest("hex").slice(0, 8), clave);
    }
    assert.notEqual(t.intents[f.intents.indexOf(i)]!.describe, t.events[f.events.indexOf(e)]!.describe, `${f.id}.${i.name}`);
  }
  for (const p of ["capsulas.caja", "inventario.barra", "lectura.pagina", "lucha.habilidad"]) assert.ok(pares.includes(p), p);
});
