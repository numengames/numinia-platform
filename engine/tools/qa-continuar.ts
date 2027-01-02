// A QA session is a NEW world folder, so what a tester earned in the last one was left behind. This copies ONLY what belongs to people
// from the previous session's folder into the new one, before the engine starts:
//   node tools/qa-continuar.ts <sessions folder> <this session> [template] [language]     (each session = <folder>/<name>/mundo)
// Only of whoever has a tester record there (qa-auto `qa:<id>`): a visitor of the last session leaves nothing behind in the next.
// Carried (store entries, by key): quest book and rewards granted (misiones p: c:), bag and action bar (inventario i: b:), goods and the one worn (bienes b: f: d: l:),
// the fishing basket (pesca c:), the tests seen or answered (qa-auto qa:), chosen name (roles n:) and a house avatar (avatar id:). Never: roles, owners, bans, positions, what people built, verdicts, session logs.
// Everything stays in the QA folders of this machine; identities are the opaque ids those files already hold and are never printed.
// The QA checklist changes between builds and its progress is a step NUMBER, so each session notes the order of its tests (qa-continua.json): with
// another order the tester goes back to the first test not done; with no note (a session from before this tool) that list starts again.
// Runs once per session (that note is also the mark): a restart of the same session never overwrites newer progress.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { leerFoto, repetirDiario } from "../packages/server/src/datos.ts";
import { carpetaMundo, EJEMPLO, esMundoNuevo, plantillaPorNombre, sembrar, sembrarIdioma } from "../packages/server/src/mundo-carpeta.ts";
import type { Plegado } from "../packages/server/src/datos.ts";
import { CLAVES_QA, MISIONES_QA, pasosDeMision } from "../packages/server/src/qa-aventura.ts";

export const NOTA = "qa-continua.json";
const LLEVA: Record<string, readonly string[]> = { misiones: ["p:", "c:"], inventario: ["i:", "b:"], bienes: ["b:", "f:", "d:", "l:"], roles: ["n:"], avatar: ["id:"], pesca: ["c:"], "qa-auto": ["qa:"] };
export type Orden = Record<string, readonly string[]>; // QA quest -> its test keys, in order
type Activa = { paso: number; hechos?: string[] } & Record<string, unknown>;

/** This build's checklist. */
export const ordenActual = (): Orden => Object.fromEntries(MISIONES_QA.map((m) => [m, pasosDeMision(m).filter((c) => CLAVES_QA.includes(c))]));

/** A quest book made under `antes`, for a world whose checklist is `ahora`. Quests that are not of the checklist are left as they are. */
export function ajustarLibro(libro: unknown, antes: Orden | null, ahora: Orden): unknown {
  if (!libro || typeof libro !== "object" || Array.isArray(libro)) return libro;
  const p = structuredClone(libro) as { activas?: Record<string, Activa>; seguida?: string };
  for (const [id, act] of Object.entries(p.activas ?? {})) {
    const nuevos = ahora[id], viejos = antes?.[id];
    if (!nuevos) { if (id.startsWith("qa-pruebas-")) delete p.activas![id]; continue; }
    if (!viejos) { delete p.activas![id]; continue; }
    if (viejos.length === nuevos.length && viejos.every((c, n) => c === nuevos[n])) continue;
    const hechas = new Set([...viejos.slice(0, act.paso), ...(act.hechos ?? [])]), n = nuevos.findIndex((c) => !hechas.has(c));
    if (n < 0) delete p.activas![id]; // every test left was already done
    else p.activas![id] = { paso: n, tiene: act.tiene ?? [], hechos: [] };
  }
  if (p.seguida && !p.activas?.[p.seguida]) p.seguida = "";
  return p;
}

/** What the QA watcher knows of a person, by test key: a list counts as finished only if every test it has NOW was seen or answered. */
export function ajustarPruebas(ficha: unknown, ahora: Orden): unknown {
  const f = ficha as { pasos?: Record<string, { auto?: unknown; veredicto?: unknown }> } | null;
  if (!f || typeof f !== "object" || !f.pasos || typeof f.pasos !== "object") return ficha;
  const pasos = f.pasos;
  const hechas = Object.keys(ahora).filter((m) => ahora[m].length > 0 && ahora[m].every((c) => pasos[c]?.veredicto || (c !== "primer-paso" && pasos[c]?.auto)));
  return { ...f, hechas };
}

function plegar(datos: string, id: string): Plegado | null {
  const foto = join(datos, `${id}.json`), diario = join(datos, `${id}.jsonl`);
  if (!existsSync(foto) && !existsSync(diario)) return null;
  const m: Plegado = { version: 0, state: new Map(), store: new Map() };
  if (existsSync(foto)) leerFoto(readFileSync(foto, "utf8"), m);
  if (existsSync(diario)) repetirDiario(readFileSync(diario, "utf8"), m);
  return m;
}
/** Whose an entry is, by the shape each feature gives its key: `<p>:<id>`, plus pages (`i:<id>:<n>`, `d:<id>~<n>`), the grant
 * record (`c:<quest>:<id>`) and the goods, whose key names the object and whose value names the owner. */
function esDe(feature: string, k: string, v: unknown, quienes: ReadonlySet<string>): boolean {
  if (feature === "bienes" && (k.startsWith("b:") || k.startsWith("f:"))) return quienes.has(String((v as { dueno?: unknown } | null)?.dueno));
  const resto = k.slice(k.indexOf(":") + 1);
  if (feature === "misiones" && k.startsWith("c:")) return [...quienes].some((q) => resto.endsWith(`:${q}`));
  if (feature === "inventario" && k.startsWith("i:")) return quienes.has(resto) || quienes.has(resto.replace(/:\d+$/, ""));
  if (feature === "bienes" && k.startsWith("d:")) return quienes.has(resto.replace(/~\d+$/, ""));
  return quienes.has(resto);
}
/** The ids that have a tester record in a session. */
const probadores = (datos: string): Set<string> => new Set([...(plegar(datos, "qa-auto")?.store.keys() ?? [])].filter((k) => k.startsWith("qa:")).map((k) => k.slice(3)));
/** What a session holds of people: of `quienes`, or of anyone when not given. */
const personales = (datos: string, id: string, quienes?: ReadonlySet<string>): { version: number; entradas: [string, unknown][] } => {
  const m = plegar(datos, id);
  const entradas = m ? [...m.store].filter(([k, v]) => LLEVA[id].some((p) => k.startsWith(p)) && (id !== "avatar" || (v as { tipo?: unknown } | null)?.tipo === "casa") && (!quienes || esDe(id, k, v, quienes))) : [];
  return { version: m?.version ?? 0, entradas };
};
const escribir = (ruta: string, texto: string) => { writeFileSync(`${ruta}.tmp`, texto, { mode: 0o600 }); renameSync(`${ruta}.tmp`, ruta); };

export type Resultado = { ok: true; de: string | null; entradas: number; ya?: true; sinFicha?: string } | { ok: false; error: string };
/** Fill session `actual` (its world folder already born, its engine not started) from the latest earlier session that holds anything of a person. */
export function continuar(sesiones: string, actual: string, ahora: Orden = ordenActual()): Resultado {
  const mundo = join(sesiones, actual, "mundo"), datos = join(mundo, "datos"), nota = join(mundo, NOTA);
  if (!existsSync(mundo)) return { ok: false, error: `${mundo} does not exist: let the world be born from its template first` };
  if (existsSync(nota)) return { ok: true, de: null, entradas: 0, ya: true };
  const ocupados = Object.keys(LLEVA).filter((id) => existsSync(join(datos, `${id}.json`)) || existsSync(join(datos, `${id}.jsonl`)));
  if (ocupados.length) return { ok: false, error: `${datos} already has ${ocupados.join(", ")}: this session has been played, nothing copied` };
  try {
    let de: string | null = null, entradas = 0, sinFicha: string | undefined;
    // session names are dates (2026-12-22-0900): their order is the order of time
    const previas = readdirSync(sesiones, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name < actual).map((e) => e.name).sort().reverse();
    for (const s of previas) {
      const viejo = join(sesiones, s, "mundo"), deAlguien = (quienes?: ReadonlySet<string>) => Object.keys(LLEVA).map((id) => ({ id, ...personales(join(viejo, "datos"), id, quienes) })).filter((x) => x.entradas.length);
      if (!deAlguien().length) continue;
      const partes = deAlguien(probadores(join(viejo, "datos")));
      if (!partes.length) { sinFicha = s; break; }
      const antes = existsSync(join(viejo, NOTA)) ? (JSON.parse(readFileSync(join(viejo, NOTA), "utf8")) as { pruebas: Orden }).pruebas : null;
      mkdirSync(datos, { recursive: true });
      const t = new Date().toISOString();
      const textos = partes.map((x) => [x.id, x.entradas.map(([key, v]) => JSON.stringify({ t, v: x.version, op: "k", key, value: x.id === "qa-auto" ? ajustarPruebas(v, ahora) : x.id === "misiones" && key.startsWith("p:") ? ajustarLibro(v, antes, ahora) : v }) + "\n").join("")]);
      for (const [id, texto] of textos) escribir(join(datos, `${id}.jsonl`), texto);
      de = s; entradas = partes.reduce((n, x) => n + x.entradas.length, 0);
      break;
    }
    escribir(nota, JSON.stringify({ schema: "numinia-engine/qa-continua@1", de, pruebas: ahora }) + "\n");
    return { ok: true, de, entradas, ...(sinFicha ? { sinFicha } : {}) };
  } catch (e) { return { ok: false, error: `could not read or write the session data (${(e as Error)?.message ?? e})` }; }
}

if (import.meta.main) {
  const [sesiones, actual, plantilla, idioma] = process.argv.slice(2);
  if (!sesiones || !actual) { console.error("usage: node tools/qa-continuar.ts <sessions folder> <this session> [template] [language]"); process.exit(2); }
  // With a template, a world nobody has made yet is born here, as the engine would: data put in an unborn folder would stop its birth.
  const c = carpetaMundo(join(sesiones, actual, "mundo"));
  if (plantilla && esMundoNuevo(c)) {
    const p = plantillaPorNombre(plantilla);
    if (!p.ok) { console.error(`[qa-continuar] ${p.error}`); process.exit(1); }
    sembrar(c, () => {}, EJEMPLO, p.ruta, p.nombre);
    if (idioma) sembrarIdioma(c, idioma);
  }
  const r = continuar(sesiones, actual);
  if (!r.ok) { console.error(`[qa-continuar] ${r.error}`); process.exit(1); }
  console.log(`[qa-continuar] ${r.ya ? "already done for this session" : r.sinFicha ? `nothing copied: ${r.sinFicha} has no tester record` : r.de ? `${r.entradas} entries carried from ${r.de}` : "no earlier session to continue"}`);
}
