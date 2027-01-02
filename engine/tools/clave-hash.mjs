#!/usr/bin/env node
// clave-hash: turns a plain list of accepted answers into the salted hashes entorno/claves.json keeps (a designer never
// computes a hash by hand, and the answers never go into the world's files).
//
//   node tools/clave-hash.mjs --id guide --es "¿Qué es…?" --en "What is…?" --respuestas respuestas.txt [--en-fichero entorno/claves.json]
//   node tools/clave-hash.mjs --id guide --es "…" --en "…" modelo "el modelo" model
//
// One answer per line in the file (blank lines and lines starting with # are skipped). Every answer is normalised first
// (accents, case, spaces, punctuation do not matter; features/clave/normalizar.ts) and sealed with its own fresh salt.
// Without --en-fichero the entry is printed (JSON); with it, the clave of that id is added or replaced in that file (created if absent).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { normalizar } from "../features/clave/normalizar.ts";
import { sellar } from "../features/cerradura/sello.ts";
import { HUELLAS_MAX, ID_CLAVE, SCHEMA_CLAVES } from "../features/clave/feature.ts";

export const RONDAS_CLAVE = 2000;

/** The entry of claves.json for these answers: `hash` holds one seal per distinct normalised answer. Throws a sentence that says how to fix it. */
export function entradaClave({ id, es = "", en = "", respuestas }) {
  if (!ID_CLAVE.test(String(id ?? ""))) throw new Error("--id: 1 a 16 letras minúsculas, cifras o guiones (a lowercase id of 1 to 16 letters, digits or hyphens)");
  if (!String(es).trim() && !String(en).trim()) throw new Error("--es y/o --en: the question text, in at least one language");
  const distintas = [...new Set(respuestas.map(normalizar).filter(Boolean))];
  if (!distintas.length) throw new Error("no accepted answer: give at least one (words or a --respuestas file)");
  if (distintas.length > HUELLAS_MAX) throw new Error(`at most ${HUELLAS_MAX} distinct accepted answers per question (got ${distintas.length})`);
  return { id, pregunta: { es: String(es).trim(), en: String(en).trim() }, hash: distintas.map((a) => sellar(a, undefined, RONDAS_CLAVE)) };
}

/** Add or replace `entrada` in the claves.json object (a new one when `crudo` is null). */
export function mezclar(crudo, entrada) {
  const base = crudo && typeof crudo === "object" && !Array.isArray(crudo) ? crudo : {};
  const claves = (Array.isArray(base.claves) ? base.claves : []).filter((c) => c?.id !== entrada.id);
  return { schema: SCHEMA_CLAVES, ...base, claves: [...claves, entrada] };
}

function main(argv) {
  const o = { respuestas: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--id") o.id = argv[++i];
    else if (a === "--es") o.es = argv[++i];
    else if (a === "--en") o.en = argv[++i];
    else if (a === "--respuestas") o.fichero = argv[++i];
    else if (a === "--en-fichero") o.destino = argv[++i];
    else if (a.startsWith("--")) throw new Error(`unknown option ${a}`);
    else o.respuestas.push(a);
  }
  if (o.fichero) o.respuestas.push(...readFileSync(o.fichero, "utf8").split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#")));
  const entrada = entradaClave(o);
  if (!o.destino) { console.log(JSON.stringify(entrada, null, 2)); return; }
  const actual = existsSync(o.destino) ? JSON.parse(readFileSync(o.destino, "utf8")) : null;
  writeFileSync(o.destino, `${JSON.stringify(mezclar(actual, entrada), null, 2)}\n`);
  console.log(`${o.destino}: clave «${o.id}» con ${entrada.hash.length} huella(s)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`clave-hash: ${e.message}`); process.exit(1); }
}
