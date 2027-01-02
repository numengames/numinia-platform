// proponer (A11-M8): an AI says "I would change this" and gets the change as a unified diff. Nothing is applied, sent to the world or kept:
// a person saves the diff and runs `git apply` in the world folder if they like it. Node only, so it is plugged in by tools/mcp-mundo.ts.
//
// Who may read what: a diff of an existing file shows its old lines, so this tool reads the world's files ONLY from a folder that whoever runs
// the bridge hands it (`--aventura`). Without that folder it never touches the disk of any world: it proposes new files, checked on their own,
// and answers the same whether a file exists or not. It never reads agentes/ (who gets in), nor anything outside the folder, nor a symlink.
//
// The check is the very one of tools/aventura.ts, run over a throwaway copy (outside the world) with the proposed files laid on top.
import { execFile } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { T } from "./fuente.ts";
import { ErrorHerramienta } from "./mcp.ts";
import type { HerramientaMcp } from "./mcp.ts";
import { limpia, material } from "./percepcion.ts";

export const PROPUESTA_FICHEROS_MAX = 8;               // files in one proposal
export const PROPUESTA_FICHERO_MAX = 16 * 1024;        // bytes of one proposed (or replaced) file
export const PROPUESTA_TOTAL_MAX = 48 * 1024;          // bytes of all the proposed files together
const PROBLEMAS_MAX = 30, RECHAZO_MAX = PROBLEMAS_MAX * 420 + 600, COMPROBAR_MS = 30_000, CONTEXTO = 3;

/** One more line for the server's `instructions` when this tool is plugged in. */
export const INSTRUCCIONES_PROPONER = "To suggest a change to the adventure's files without touching the world (no permission to build needed), use «proponer»: it returns a diff that a person applies.";

const CARPETAS = ["misiones", "pnj", "cosas", "secuencias", "objetos", "escenas", "particulas"];
const RUTA = new RegExp(`^(?:(?:${CARPETAS.join("|")})/[a-z0-9][a-z0-9-]{0,31}\\.json|ficha\\.json|LEEME-IA\\.md)$`);
const COPIAR = [...CARPETAS, "habitantes", "idiomas"]; // what the checker reads; never agentes/
const SUELTOS = ["ficha.json", "LEEME-IA.md"];
/** Text that would close the fence of the answer, that a diff cannot carry faithfully, or that hides from the person who reviews it (invisible and direction marks, a lone CR). */
const PROHIBIDO = /<\s*\/?\s*material|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff]|\r(?!\n)/i;

const bytes = (t: string): number => Buffer.byteLength(t);
const lineas = (t: string): string[] => t.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const marcar = (signo: string, l: string): string => (l.endsWith("\n") ? `${signo}${l}` : `${signo}${l}\n\\ No newline at end of file\n`);

/** The unified diff of one file (`antes` null = it is new). One hunk: from the first changed line to the last. */
export function diffDe(ruta: string, antes: string | null, despues: string): string {
  const a = lineas(antes ?? ""), b = lineas(despues);
  let i = 0, f = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (f < a.length - i && f < b.length - i && a[a.length - 1 - f] === b[b.length - 1 - f]) f++;
  const desde = Math.max(0, i - CONTEXTO), cola = Math.min(f, CONTEXTO), finA = a.length - f + cola, finB = b.length - f + cola;
  const rango = (n: number) => `${n ? desde + 1 : 0},${n}`;
  return `diff --git a/${ruta} b/${ruta}\n${antes === null ? "new file mode 100644\n--- /dev/null\n" : `--- a/${ruta}\n`}+++ b/${ruta}\n`
    + `@@ -${rango(finA - desde)} +${rango(finB - desde)} @@\n`
    + [...a.slice(desde, i).map((l) => marcar(" ", l)), ...a.slice(i, a.length - f).map((l) => marcar("-", l)),
      ...b.slice(i, b.length - f).map((l) => marcar("+", l)), ...a.slice(a.length - f, finA).map((l) => marcar(" ", l))].join("");
}

/** A regular file reached without any symlink below `raiz`: its text; null = there is none; undefined = it is there and is not read. */
function leer(raiz: string, ruta: string): string | null | undefined {
  let p = raiz;
  const partes = ruta.split("/");
  for (const [n, parte] of partes.entries()) {
    p = join(p, parte);
    let st;
    try { st = lstatSync(p); } catch (e) { return (e as NodeJS.ErrnoException).code === "ENOENT" ? null : undefined; }
    if (st.isSymbolicLink() || (n < partes.length - 1 ? !st.isDirectory() : !st.isFile() || st.size > 64 * 1024)) return undefined;
  }
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(p)); } catch { return undefined; }
}

/** The throwaway copy of the folder the checker reads, laid out like a world (aventura/ next to datos/ and entorno/). */
function copiar(origen: string | null, destino: string): void {
  mkdirSync(destino, { recursive: true });
  if (!origen) return;
  const poner = (ruta: string) => { const t = leer(origen, ruta); if (typeof t === "string") { mkdirSync(dirname(join(destino, ruta)), { recursive: true }); writeFileSync(join(destino, ruta), t); } };
  for (const c of COPIAR) {
    try { if (lstatSync(join(origen, c)).isDirectory()) for (const n of readdirSync(join(origen, c))) poner(`${c}/${n}`); } catch { /* no such folder */ }
  }
  SUELTOS.forEach(poner);
  for (const vecino of ["entorno", "datos/activos"]) { // only looked at (translations of entorno/, uploaded models)
    const de = join(dirname(origen), vecino), a = join(dirname(destino), vecino);
    if (existsSync(de)) { mkdirSync(dirname(a), { recursive: true }); symlinkSync(de, a); }
  }
}

/** What a program launched by the bridge (the checker, the speech command) inherits: never the bridge's keys. */
export const entornoLimpio = (): NodeJS.ProcessEnv => Object.fromEntries(["PATH", "HOME", "LANG", "TMPDIR", "TEMP", "TMP", "SystemRoot"].flatMap((k) => (process.env[k] === undefined ? [] : [[k, process.env[k]]])));

/** The problems tools/aventura.ts finds in a folder. */
function problemas(comprobador: readonly string[], carpeta: string, senal?: AbortSignal): Promise<string[]> {
  return new Promise((ok, mal) => {
    execFile(process.execPath, [...comprobador, carpeta], { timeout: COMPROBAR_MS, maxBuffer: 1 << 20, signal: senal, env: entornoLimpio() }, (_e, salida) => {
      if (!/^(Todo en orden\.|\d+ problema\(s\))/m.test(salida)) return mal(new ErrorHerramienta("SIN_CONFIRMAR", T("I could not check the files, so there is no diff.")));
      ok(salida.split("\n").filter((l) => l.startsWith("  ✗ ")).map((l) => l.slice(4)));
    });
  });
}

const rechazo = (lista: readonly string[]): never => {
  const mas = lista.length > PROBLEMAS_MAX ? [T`- and ${lista.length - PROBLEMAS_MAX} more`] : [];
  throw Object.assign(new ErrorHerramienta("CAMPO_MAL_PUESTO", `${T("There is no diff: fix each problem (file, path and how) and repeat. Nothing has changed.")}\n${material([...lista.slice(0, PROBLEMAS_MAX).map((x) => `- ${limpia(x, 400)}`), ...mas])}`), { largo: RECHAZO_MAX });
};

type OpcionesProponer = {
  /** The arguments that make Node run tools/aventura.ts; the folder to check is added at the end. */
  comprobador: readonly string[];
  /** The world's aventura/ folder, if whoever runs the bridge lets this AI read it; null = it reads nothing. */
  carpeta?: string | null;
};

export function herramientaProponer(o: OpcionesProponer): HerramientaMcp {
  const raiz = o.carpeta ? resolve(o.carpeta) : null;
  let cola: Promise<unknown> = Promise.resolve(); // one check at a time: each one starts processes
  const enCola = <T>(f: () => Promise<T>): Promise<T> => { const r = cola.then(f); cola = r.catch(() => {}); return r; };
  return {
    name: "proponer", annotations: { readOnlyHint: true, openWorldHint: false },
    description: T("Suggest a change to the adventure's files WITHOUT changing anything: give the whole new content of each file and you get a unified diff, checked, for a person to apply with `git apply` in the world folder. Changing a file that exists needs the bridge to have been given the adventure folder."),
    inputSchema: { type: "object", additionalProperties: false, required: ["ficheros"], properties: {
      ficheros: { type: "object", description: T("the new content of each file, by its path inside aventura/: {\"pnj/ana.json\": {…}, \"LEEME-IA.md\": \"text\"}") },
    } },
    ejecutar: (args, senal) => enCola(async () => {
      senal?.throwIfAborted();
      const pedidos = typeof args.ficheros === "object" && args.ficheros !== null && !Array.isArray(args.ficheros) ? Object.entries(args.ficheros) : [];
      if (!pedidos.length || pedidos.length > PROPUESTA_FICHEROS_MAX) rechazo([T`ficheros: give between 1 and ${PROPUESTA_FICHEROS_MAX} files by their path`]);
      const malos: string[] = [], cambios: { ruta: string; antes: string | null; despues: string }[] = [];
      let total = 0;
      for (const [ruta, v] of pedidos) {
        if (!RUTA.test(ruta)) { malos.push(T`${limpia(ruta, 120)}: path: use <folder>/<id>.json (folders: ${CARPETAS.join(", ")}; id of a-z, 0-9 and hyphens), ficha.json or LEEME-IA.md, inside aventura/`); continue; }
        const despues = typeof v === "string" ? v : typeof v === "object" && v !== null && ruta.endsWith(".json") ? `${JSON.stringify(v, null, 2)}\n` : "";
        total += bytes(despues);
        if (!despues) { malos.push(T`${ruta}: content: give a JSON object (or the file's text)`); continue; }
        if (bytes(despues) > PROPUESTA_FICHERO_MAX) { malos.push(T`${ruta}: size: at most ${PROPUESTA_FICHERO_MAX} bytes per file; shorten or split it`); continue; }
        if (PROHIBIDO.test(despues)) { malos.push(T`${ruta}: content: take out control characters and any «material» tag`); continue; }
        const antes = raiz ? leer(raiz, ruta) : null;
        if (antes === undefined || (antes !== null && (bytes(antes) > PROPUESTA_FICHERO_MAX || PROHIBIDO.test(antes)))) { malos.push(T`${ruta}: file: today's file cannot be read from here (a link, too big or not plain text), so it is neither shown nor changed`); continue; }
        if (antes !== despues) cambios.push({ ruta, antes, despues });
      }
      if (total > PROPUESTA_TOTAL_MAX) malos.push(T`ficheros: size: at most ${PROPUESTA_TOTAL_MAX} bytes in all; propose it in parts`);
      if (malos.length) rechazo(malos);
      if (!cambios.length) return T("There is nothing to propose: the files are already like that.");
      const tmp = mkdtempSync(join(tmpdir(), "proponer-"));
      let nuevos: string[], viejos: number;
      try {
        const antes = join(tmp, "antes", "aventura"), despues = join(tmp, "despues", "aventura");
        copiar(raiz, antes); copiar(raiz, despues);
        for (const c of cambios) { mkdirSync(dirname(join(despues, c.ruta)), { recursive: true }); writeFileSync(join(despues, c.ruta), c.despues); }
        const [ya, con] = [await problemas(o.comprobador, antes, senal), await problemas(o.comprobador, despues, senal)];
        nuevos = con.filter((p) => !ya.includes(p) || cambios.some((c) => p.startsWith(c.ruta)));
        viejos = con.length - nuevos.length;
      } finally { rmSync(tmp, { recursive: true, force: true }); }
      if (nuevos.length) rechazo(nuevos);
      const diff = cambios.map((c) => diffDe(`aventura/${c.ruta}`, c.antes, c.despues)).join("");
      return [
        T("This is only a proposal: nothing has changed. A person saves the diff as it is (ending in a newline) and runs `git apply` in the world folder."),
        ...(raiz ? [] : [T("I have not been given the world's files: these are proposed as NEW files and were checked on their own. If one already exists, `git apply` will refuse it; I neither show nor change it.")]),
        ...(viejos ? [T`The world already had ${viejos} problem(s) in other files; this proposal does not fix them.`] : []),
        material([diff.slice(0, -1)]),
      ].join("\n");
    }),
  };
}
