// Flaky tests in the open. A test that fails in the suite and passes when its file runs again alone keeps the gate green only if it is
// declared in test/inestables.json: { file, test, reason, date }, at most TOPE entries, each good for DIAS days.
// This file is also the test reporter the gate hands to `node --test` (one JSON line per passed or failed test).
// Declare one:  node tools/inestables.ts declarar <file> <test name> <reason>
import { readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const LISTA = "test/inestables.json";
export const TOPE = 5;
export const DIAS = 30;

export type Entrada = { file: string; test: string; reason: string; date: string };
export type Caso = { file: string; test: string };

type Evento = { type: string; data: { name: string; file?: string; skip?: unknown; todo?: unknown; details?: { type?: string; error?: { failureType?: string } } } };

export default async function* informar(source: AsyncIterable<Evento>): AsyncGenerator<string> {
  for await (const { type, data } of source) {
    if (type !== "test:pass" && type !== "test:fail") continue;
    // a todo never counts, a skip is not a pass, a suite that fails only because a child did is not a test of its own
    if (data.todo !== undefined || data.skip !== undefined) continue;
    if (data.details?.error?.failureType === "subtestsFailed" || (type === "test:pass" && data.details?.type === "suite")) continue;
    const file = data.file ? relative(process.cwd(), data.file).split(sep).join("/") : "";
    // a file that breaks as a whole is reported under its own path: keep it relative, or the list would hold this machine's folders
    yield `${JSON.stringify({ ok: type === "test:pass", file, test: data.file && data.name.endsWith(file) ? file : data.name })}\n`;
  }
}

const dia = (s: string): number => (/^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toJSON()?.startsWith(s) ? Date.parse(`${s}T00:00:00Z`) / 86_400_000 : NaN);
const hoyUtc = (): string => new Date().toISOString().slice(0, 10);

/** The list, split in entries that still cover and expired ones. `errores` = the file itself is wrong. */
export function leerLista(root: string, hoy = hoyUtc()): { vigentes: Entrada[]; caducadas: Entrada[]; errores: string[] } {
  const vigentes: Entrada[] = [], caducadas: Entrada[] = [], errores: string[] = [];
  let tests: unknown;
  try { tests = (JSON.parse(readFileSync(join(root, LISTA), "utf8")) as { tests?: unknown }).tests; } catch (e) { errores.push(`${LISTA} no se puede leer: ${(e as Error).message}`); }
  if (tests !== undefined && !Array.isArray(tests)) errores.push(`${LISTA}: "tests" tiene que ser una lista`);
  if (!Array.isArray(tests)) return { vigentes, caducadas, errores: errores.length ? errores : [`${LISTA}: falta "tests"`] };
  if (tests.length > TOPE) errores.push(`${LISTA} tiene ${tests.length} entradas y el tope es ${TOPE}: arregla una prueba y quita la suya`);
  for (const [i, x] of (tests as Partial<Entrada>[]).entries()) {
    const texto = (v: unknown) => typeof v === "string" && v.trim() !== "";
    const edad = dia(hoy) - dia(String(x?.date));
    if (!x || !texto(x.file) || !texto(x.test) || !texto(x.reason) || !(edad >= 0)) errores.push(`${LISTA} tests[${i}]: pide file, test, reason y date (AAAA-MM-DD, no futura)`);
    else (edad > DIAS ? caducadas : vigentes).push(x as Entrada);
  }
  return { vigentes, caducadas, errores };
}

const es = (a: Caso, b: Caso) => a.file === b.file && a.test === b.test;

/** The closing lines of the gate: every flaky test by name, what to do about the undeclared ones, and the count last. */
export function resumen(inestables: Caso[], lista: ReturnType<typeof leerLista>): { ok: boolean; lineas: string[]; sinDeclarar: number } {
  const lineas: string[] = [];
  let sinDeclarar = 0;
  const q = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
  for (const c of inestables) {
    const d = lista.vigentes.find((x) => es(x, c));
    if (d) { lineas.push(`INESTABLE declarada (${d.date}, ${d.reason}): ${c.file} · ${c.test}`); continue; }
    sinDeclarar++;
    const vieja = lista.caducadas.find((x) => es(x, c));
    lineas.push(`INESTABLE SIN DECLARAR${vieja ? ` (su entrada del ${vieja.date} caducó)` : ""}: ${c.file} · ${c.test}`);
    lineas.push(`  declarar: node tools/inestables.ts declarar ${q(c.file)} ${q(c.test)} 'motivo'`);
  }
  if (sinDeclarar) lineas.push("Qué hacer: si es carga del PC, repite `npm run gates` con la máquina libre; si vuelve a salir, arréglala o declárala con la orden de arriba y haz commit.");
  for (const e of lista.errores) lineas.push(`LISTA MAL: ${e}`);
  for (const x of lista.caducadas) lineas.push(`Entrada caducada (más de ${DIAS} días), quítala o renuévala: ${x.file} · ${x.test}`);
  lineas.push(`Inestables: ${inestables.length} (${inestables.length - sinDeclarar} declaradas, ${sinDeclarar} sin declarar).`);
  return { ok: sinDeclarar === 0 && lista.errores.length === 0, lineas, sinDeclarar };
}

/** Adds (or renews) one entry dated today; expired ones leave. Returns the reason it could not, or "". */
export function declarar(root: string, nueva: Caso & { reason: string }, hoy = hoyUtc()): string {
  const { vigentes, errores } = leerLista(root, hoy);
  if (errores.length) return errores.join("; ");
  const tests = [...vigentes.filter((x) => !es(x, nueva)), { ...nueva, date: hoy }];
  if (tests.length > TOPE) return `la lista ya tiene ${TOPE} entradas vigentes (el tope): arregla una antes de declarar otra`;
  writeFileSync(join(root, LISTA), `${JSON.stringify({ tests }, null, 2)}\n`);
  return "";
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const [orden, file, test, reason] = process.argv.slice(2);
  const falta = orden !== "declarar" || !file || !test || !reason?.trim();
  const error = falta ? "uso: node tools/inestables.ts declarar <fichero> <prueba> <motivo>" : declarar(join(fileURLToPath(import.meta.url), "../.."), { file, test, reason });
  console.log(error || `declarada en ${LISTA}: ${file} · ${test} (caduca en ${DIAS} días)`);
  process.exit(error ? 1 : 0);
}
