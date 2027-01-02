// banco-ia: the file tools a player gets in a folder task (what a coding agent has on a world folder), and how the folder is read and checked.
// They are the bench's own, not the bridge's: the bridge has no tool that writes a world's files.
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import type { ToolInfo, ToolResult } from "./tipos.ts";

const COMPROBADOR = join(import.meta.dirname, "..", "aventura.ts");
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const ruta = { type: "string", description: "path inside the world folder, e.g. aventura/pnj/ana.json" };

export const HERRAMIENTAS_CARPETA: readonly ToolInfo[] = [
  { name: "listar_ficheros", description: "Every file of the world folder.", inputSchema: obj({}) },
  { name: "leer_fichero", description: "The text of one file of the world folder.", inputSchema: obj({ ruta }) },
  { name: "escribir_fichero", description: "Write one whole file of the world folder (creates it).", inputSchema: obj({ ruta, texto: { type: "string" } }) },
  { name: "comprobar_mundo", description: "Check the world folder's adventure (aventura/): what loads and every problem with its file.", inputSchema: obj({}) },
];

/** Every file under `dir`, by relative path, sorted: its text. */
export function ficheros(dir: string): Map<string, string> {
  const rutas = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name)));
  return new Map(rutas.sort().map((r) => [r, readFileSync(join(dir, r), "utf8")]));
}

/** tools/aventura.ts over the folder's aventura/: its output (the temporary path taken out) and whether all is in order. */
export function comprobar(dir: string): { ok: boolean; text: string } {
  const r = spawnSync(process.execPath, [COMPROBADOR, join(dir, "aventura")], { encoding: "utf8", timeout: 20_000 });
  return { ok: r.status === 0, text: String(r.stdout).replaceAll(`${dir}/`, "") };
}

export function herramientaCarpeta(dir: string, name: string, args: Record<string, unknown>): ToolResult {
  if (name === "listar_ficheros") return { text: [...ficheros(dir).keys()].join("\n"), isError: false };
  if (name === "comprobar_mundo") return { text: comprobar(dir).text, isError: false };
  const r = String(args.ruta ?? "");
  if (!/^[\w@-][\w.@-]*(\/[\w@-][\w.@-]*)*$/.test(r)) return { text: "ruta: a relative path inside the world folder", isError: true };
  try {
    if (name === "leer_fichero") return { text: readFileSync(join(dir, r), "utf8"), isError: false };
    mkdirSync(dirname(join(dir, r)), { recursive: true });
    writeFileSync(join(dir, r), String(args.texto ?? ""));
    return { text: "written", isError: false };
  } catch (e) { return { text: String((e as NodeJS.ErrnoException).code ?? "error"), isError: true }; }
}
