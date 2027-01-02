// The prose of the features' declarations, out of the first load.
//
// Every features/<name>/feature.ts says in words what the piece, each of its verbs and events, its shared state and its store do
// (`describe: "…"`). The server reads those words to make the catalog it sends on join; the page never reads them — the Book of
// know-how, the agents and the settings group names get them from that catalog — it only checks that they are not empty. Yet they were
// ~36 kB of the first load in brotli.
//
// In the PAGE build this plugin does two things:
//   1. `transform`: in the code of features/<name>/feature.ts, every `describe` string literal of a `defineFeature({…})` call (the
//      piece's own, `state`, `store`, each `intents.<verb>` and `events.<event>`) becomes «·» (one character: it stays non-empty, so the
//      validation still passes). The settings' own `describe` stays: the menu shows it. So does the piece's own line when the piece
//      has `ajustes` (the settings menu uses it as the group's description).
//   2. `load`: the virtual module `virtual:describe-funciones` holds ALL the real words, read from the very declarations the server
//      loads (so nothing is lost, also the texts that are not plain literals). It is imported with `import()`, so it travels as its
//      own chunk, only when someone asks (apps/plaza/describe-funciones.ts).
// The server, the CLI and the tests load features/*/feature.ts untouched: nothing here runs there.
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** What stays in the page where a text was. One character: non-empty (the declaration's validation asks for text) and the same everywhere (compresses to nothing). */
export const MARCA = "·";
export const MODULO_VIRTUAL = "virtual:describe-funciones";
const ID_VIRTUAL = `\0${MODULO_VIRTUAL}`;
const ES_DECLARACION = /[\\/]features[\\/](?:[^\\/]+[\\/]feature|colocar)\.ts(?:\?|$)/;

const clave = (p) => (p.key?.type === "Identifier" && !p.computed ? p.key.name : p.key?.type === "Literal" ? String(p.key.value) : null);
const propiedad = (obj, nombre) => (obj?.type === "ObjectExpression" ? obj.properties.find((p) => p.type === "Property" && clave(p) === nombre) : undefined);
const esTexto = (n) => n?.type === "Literal" && typeof n.value === "string" && n.value !== "";

/** Every node of the tree, parents first. */
function* recorrer(n) {
  if (!n || typeof n.type !== "string") return;
  yield n;
  for (const [k, v] of Object.entries(n)) {
    if (k === "loc" || k === "range") continue;
    if (Array.isArray(v)) { for (const x of v) yield* recorrer(x); } else if (v && typeof v === "object") yield* recorrer(v);
  }
}

/** The `describe` string literals of one declaration object that the page does not read, as AST nodes. */
export function textosSueltos(decl) {
  const nodos = [];
  const poner = (obj) => { const d = propiedad(obj, "describe"); if (d && esTexto(d.value)) nodos.push(d.value); };
  if (!propiedad(decl, "ajustes")) poner(decl); // with settings, the menu reads the piece's line as the group's description
  for (const k of ["state", "store"]) poner(propiedad(decl, k)?.value);
  for (const k of ["intents", "events"]) {
    const grupo = propiedad(decl, k)?.value;
    if (grupo?.type === "ObjectExpression") for (const m of grupo.properties) if (m.type === "Property") poner(m.value);
  }
  return nodos;
}

/** The code of a declarations file with those texts replaced by the mark. `parse` is the bundler's own (JS in, ESTree out): the file is read after the TypeScript is gone. */
export function quitarDescribe(codigo, parse) {
  const nodos = [];
  for (const n of recorrer(parse(codigo))) {
    if (n.type === "CallExpression" && n.callee?.type === "Identifier" && n.callee.name === "defineFeature" && n.arguments[0]?.type === "ObjectExpression") nodos.push(...textosSueltos(n.arguments[0]));
    // the words of each field of a verb: `explica(fields, { name: "…" })`
    if (n.type === "CallExpression" && n.callee?.type === "Identifier" && n.callee.name === "explica" && n.arguments[1]?.type === "ObjectExpression") {
      for (const p of n.arguments[1].properties) if (p.type === "Property" && (esTexto(p.value) || p.value?.type === "TemplateLiteral")) nodos.push(p.value);
    }
  }
  let fuera = codigo;
  for (const n of nodos.sort((a, b) => b.start - a.start)) fuera = fuera.slice(0, n.start) + JSON.stringify(MARCA) + fuera.slice(n.end);
  return { codigo: fuera, cuantos: nodos.length };
}

const palabras = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, v.describe]));

/** All the words of one declaration, from the declaration itself. */
export function textosDe(f) {
  return { describe: f.describe, ...(f.state ? { state: f.state.describe } : {}), ...(f.store ? { store: f.store.describe } : {}), intents: palabras(f.intents), events: palabras(f.events) };
}

/** `{ <feature id>: texts }` for every declaration exported by features/<name>/feature.ts (the files the server loads, with their full words). */
export async function leerTextos(repo) {
  const fuera = {};
  for (const carpeta of readdirSync(join(repo, "features")).sort()) {
    const fichero = join(repo, "features", carpeta, "feature.ts");
    if (!existsSync(fichero)) continue;
    const modulo = await import(pathToFileURL(fichero).href);
    for (const v of Object.values(modulo)) {
      if (v && typeof v === "object" && typeof v.id === "string" && typeof v.describe === "string" && "issues" in v) fuera[v.id] = textosDe(v);
    }
  }
  return fuera;
}

/** The Vite plugin. In `vite build` it cuts the texts out of the page; in dev the page keeps them, and the virtual module is served the same. */
export function describeDiferido({ repo }) {
  let construyendo = false, textos = null;
  return {
    name: "numinia-describe-diferido",
    configResolved(c) { construyendo = c.command === "build"; },
    resolveId(id) { return id === MODULO_VIRTUAL ? ID_VIRTUAL : null; },
    async load(id) {
      if (id !== ID_VIRTUAL) return null;
      textos ??= await leerTextos(repo);
      return `export default ${JSON.stringify(textos)};`;
    },
    transform(codigo, id) {
      if (!construyendo || !ES_DECLARACION.test(id)) return null;
      const r = quitarDescribe(codigo, (c) => this.parse(c));
      return r.cuantos ? { code: r.codigo, map: null } : null;
    },
  };
}
