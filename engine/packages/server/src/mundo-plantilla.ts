// mundo-plantilla: what a world's zip carries when it is shared as a TEMPLATE: the built world and nothing about people.
// Allow lists only: a piece, a file or a store key that is not named here does not travel (a new piece stays out until
// somebody decides it here). The ordinary copy (backup) does not go through this file.
import { leerFoto, repetirDiario, type Plegado } from "./datos.ts";

/** Pieces whose saved data travels, each with the store keys that are part of the world (never `a:<id>`: who placed it,
 * nor `e:<id>`: a person's daily allowance). */
export const PIEZAS_PLANTILLA: Readonly<Record<string, RegExp>> = {
  objetos: /^(siguiente|sembrado|suelo|ocultosIA|[csv]:.+)$/,
  elementos: /^siguiente$/,
  entorno: /(?!)/,
};

/** World files of entorno/ (look, terrain, cables, places, mechanisms). */
const ENTORNO = new Set(("altavoces ancestros asientos aspectos avatares baculos burbujas capsulas claves contadores dados dardos derribado "
  + "disparadores elementos entorno espacio-base espacios espejo fauna funciones interacciones interfaz jetpacks lecturas lucha misiones movedores "
  + "naturaleza pesca sucesos trampolines trepar videos voltereta voz-ia web").split(" ").map((n) => `entorno/${n}.json`));
/** The adventure: what was written for the world. agentes/ (who may come in, with their keys) stays out. */
const AVENTURA = /^aventura\/(ficha\.json|(LEEME|LEEME-IA|LICENSE)\.md|(misiones|pnj|cosas|escenas|objetos|habitantes|bienes|particulas|idiomas)\/[^/]+)$/;
const APP = /^apps\/[^/]+\/(app\.json|main\.ts|assets\/[^/]+)$/;

/** Whether a file that is not saved data nor an upload goes in a template. */
export const viajaEnPlantilla = (ruta: string): boolean => ENTORNO.has(ruta) || AVENTURA.test(ruta) || APP.test(ruta);

const AUTORIA = ["autor", "via", "por"];
const sinAutor = (v: unknown): unknown => Array.isArray(v) ? v.map(sinAutor)
  : typeof v === "object" && v !== null ? Object.fromEntries(Object.entries(v).filter(([k]) => !AUTORIA.includes(k)).map(([k, x]) => [k, sinAutor(x)])) : v;

/** A piece's saved data for a template: one snapshot, folded from snapshot + journal (the journal holds old values and
 * who did what, so it never travels). null = the piece stays out. A snapshot that does not read throws. */
export function datosDePlantilla(pieza: string, json?: Buffer, jsonl?: Buffer): Buffer | null {
  if (!Object.hasOwn(PIEZAS_PLANTILLA, pieza)) return null;
  const claves = PIEZAS_PLANTILLA[pieza];
  const m: Plegado = { version: 0, state: new Map(), store: new Map() };
  if (json) leerFoto(json.toString("utf8"), m);
  if (jsonl) repetirDiario(jsonl.toString("utf8"), m);
  const state = [...m.state].map(([k, v]) => [k, sinAutor(v)]);
  const store = [...m.store].filter(([k]) => claves.test(k)).map(([k, v]) => [k, sinAutor(v)]);
  return Buffer.from(JSON.stringify({ version: m.version, state, store }) + "\n");
}
