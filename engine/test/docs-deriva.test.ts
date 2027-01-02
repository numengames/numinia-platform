// DOC1: text the player or an agent reads must not drift from the code.
//  (a) a setting's note is a caveat true TODAY, never a promise («Llega con H5», «todavía no»): the engine's registry, its Spanish
//      notes and any `nota:` a feature declares in its own source;
//  (b) every docs/extender/*.md file is listed in the index of docs/EXTENDER.md (a piece nobody can find is a piece nobody uses);
//  (c) every features/<id>/ folder has docs/extender/<id>.md, or a row of the index's table naming the page that documents it.
//  (d) no file under docs/ sends the reader to a folder that is not in the repository (`work/…`, the private study).
// The checks are pure functions over data, so the last tests feed them a bad text and prove they notice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { AJUSTES_MOTOR, ES_NOTAS } from "../packages/client/src/ajustes-motor.ts";

/** Words of a promise: a note says what is true now, not what will arrive. English and Spanish. */
const PROMESA = /llega con|llegará|todav[ií]a no|pr[oó]ximamente|arrives with|coming soon|not yet|will arrive/i;

/** Notes of a list of settings (English as declared, Spanish from `esNotas`) that read like a promise. */
export function notasConPromesa(lista: readonly { grupo?: string; id: string; nota?: string }[], esNotas: Readonly<Record<string, string>>): string[] {
  const out: string[] = [];
  for (const d of lista) {
    const k = `${d.grupo}.${d.id}`;
    if (d.nota && PROMESA.test(d.nota)) out.push(`${k} (English note in packages/client/src/ajustes-motor.ts): «${d.nota}» promises something: say what is true today or delete the note`);
  }
  for (const [k, n] of Object.entries(esNotas)) {
    if (PROMESA.test(n)) out.push(`${k} (ES_NOTAS in packages/client/src/ajustes-motor.ts): «${n}» promises something: say what is true today or delete the note`);
  }
  return out;
}

/** Lines of a source text that declare a `nota:` which reads like a promise (a feature's own settings). */
export function lineasConPromesa(fichero: string, texto: string): string[] {
  const out: string[] = [];
  texto.split("\n").forEach((l, i) => { if (/\bnota\s*:\s*[T("'`]/.test(l) && PROMESA.test(l)) out.push(`${fichero}:${i + 1}: a setting note promises something: say what is true today or delete the note`); });
  return out;
}

/** The docs/extender files whose name the index never mentions. */
export function sinIndice(ficheros: readonly string[], indice: string): string[] {
  return ficheros.filter((f) => !indice.includes(`extender/${f}`)).map((f) => `docs/extender/${f}: add ONE line to the index of docs/EXTENDER.md ("- [Title](extender/${f})")`);
}

/** Pieces nobody can look up: no docs/extender/<id>.md and no table row of the index naming their page; and rows that lie. */
export function piezasSinDocumento(piezas: readonly string[], ficheros: readonly string[], indice: string): string[] {
  const filas = new Map([...indice.matchAll(/^\| `features\/([^`]+)` \|.*\]\(extender\/([^)]+)\)/gm)].map((m) => [m[1] as string, m[2] as string]));
  const out = piezas.filter((p) => !ficheros.includes(`${p}.md`) && !filas.has(p))
    .map((p) => `features/${p}: write docs/extender/${p}.md and list it in docs/EXTENDER.md, or, if another page already documents it, add the row "| \`features/${p}\` | [page.md](extender/page.md) |" to the table there`);
  for (const [p, f] of filas) {
    if (!piezas.includes(p)) out.push(`docs/EXTENDER.md: the table row of features/${p} names a folder that does not exist: delete the row`);
    if (!ficheros.includes(f)) out.push(`docs/EXTENDER.md: the table row of features/${p} links extender/${f}, which does not exist: fix the link`);
  }
  return out;
}

/** A path into a folder only its author has. `network/` or `framework/` are not it. */
const RUTA_PRIVADA = /(?<![\w-])work\/|mmo-browser-study/;

/** Files that still name such folders today: the diary, the queue and the process pages the owner has yet to clean. */
const CON_RUTAS_PRIVADAS = new Set([
  "docs/RUNLOG.md", "docs/BACKLOG.md",
]);

/** Lines of a document that point outside the repository. */
export function lineasConRutaPrivada(fichero: string, texto: string): string[] {
  if (CON_RUTAS_PRIVADAS.has(fichero)) return [];
  return texto.split("\n").flatMap((l, i) => RUTA_PRIVADA.test(l)
    ? [`${fichero}:${i + 1}: points to a folder that is not in the repository: delete the path, or summarise what it says under docs/`] : []);
}

test("docs/: no file sends the reader outside the repository", () => {
  const ficheros = readdirSync("docs", { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
    .map((d) => `${d.parentPath}/${d.name}`);
  assert.ok(ficheros.includes("docs/ci/gates.yml") && ficheros.length > 60, "the folder was read, subfolders too");
  assert.deepEqual(ficheros.flatMap((f) => lineasConRutaPrivada(f, readFileSync(f, "utf8"))), []);
});

test("settings notes: none of the engine's (English or Spanish) promises what has not arrived", () => {
  assert.deepEqual(notasConPromesa(AJUSTES_MOTOR as { grupo?: string; id: string; nota?: string }[], ES_NOTAS), []);
});

test("settings notes: no feature declares a note that promises what has not arrived", () => {
  const faltas: string[] = [];
  for (const dir of readdirSync("features", { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const f of readdirSync(`features/${dir.name}`)) {
      if (!f.endsWith(".ts")) continue;
      faltas.push(...lineasConPromesa(`features/${dir.name}/${f}`, readFileSync(`features/${dir.name}/${f}`, "utf8")));
    }
  }
  assert.deepEqual(faltas, []);
});

test("docs/EXTENDER.md lists every docs/extender/*.md", () => {
  const ficheros = readdirSync("docs/extender").filter((f) => f.endsWith(".md")).sort();
  assert.ok(ficheros.length > 40, "the folder was read");
  assert.deepEqual(sinIndice(ficheros, readFileSync("docs/EXTENDER.md", "utf8")), []);
});

test("every features/<id>/ has its page in docs/extender, by its name or by a row of the index's table", () => {
  const piezas = readdirSync("features", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  assert.ok(piezas.length > 40, "the folder was read");
  assert.deepEqual(piezasSinDocumento(piezas, readdirSync("docs/extender"), readFileSync("docs/EXTENDER.md", "utf8")), []);
});

test("the guards notice: a promise in a note, in the Spanish table, in a feature's source, and a file the index forgot", () => {
  assert.equal(notasConPromesa([{ grupo: "sonido", id: "x", nota: "Arrives with H5: nothing sounds yet." }], {}).length, 1);
  assert.equal(notasConPromesa([{ grupo: "sonido", id: "x", nota: "Reloads the page when changed." }], { "sonido.x": "Llega con H5: todavía no suena nada." }).length, 1);
  assert.equal(notasConPromesa([{ grupo: "interfaz", id: "aparato", nota: "Reloads the page when changed." }], { "interfaz.aparato": "Recarga la página al cambiarlo." }).length, 0);
  assert.equal(lineasConPromesa("features/x/feature.ts", "  { id: 'a', nota: T(\"Coming soon\", \"Próximamente\") },\n  { id: 'b', nota: \"Cambia al recargar\" },").length, 1);
  assert.equal(lineasConRutaPrivada("docs/x.md", "see work/a.md\n../mmo-browser-study/B.md\nnetwork/ and framework/").length, 2);
  assert.deepEqual(lineasConRutaPrivada("docs/RUNLOG.md", "work/a.md"), []);
  const falta = sinIndice(["a.md", "b.md"], "- [A](extender/a.md)");
  assert.equal(falta.length, 1);
  assert.match(falta[0] as string, /docs\/extender\/b\.md: add ONE line/);
  const tabla = "| `features/c` | [other](extender/other.md) |\n| `features/gone` | [x](extender/x.md) |";
  const piezas = piezasSinDocumento(["a", "b", "c"], ["a.md", "other.md"], tabla);
  assert.equal(piezas.length, 3);
  assert.match(piezas[0] as string, /^features\/b: write docs\/extender\/b\.md/);
  assert.match(piezas[1] as string, /features\/gone names a folder that does not exist/);
  assert.match(piezas[2] as string, /extender\/x\.md, which does not exist/);
});
