// contenido-mcp (A10-M3): the tools with which an outside AI writes people, quests and things into the world it is in: look, check, apply, take back.
// They plug into the bridge with its option `mas`, like verbos-mcp.ts, and are not in the bundle for hosts that are not Node (its upload budget).
// Nothing is decided here: the server checks the whole package with the adventure's own reader and the AI's permission (features/misiones/contenido.ts).
// What comes back was written by others (names, ids, a file's words inside a problem): it goes in the <material> block, never as instructions.
import { T } from "./fuente.ts";
import type { Msg } from "../../feature/src/index.ts";
import { ErrorHerramienta } from "./mcp.ts";
import type { HerramientaMcp } from "./mcp.ts";
import type { PuertaMundo } from "./mcp-mundo.ts";
import { limpia, material, montar } from "./percepcion.ts";

const TROZO = 512, TROZOS_MAX = 128;                 // features/misiones/contenido.ts LIM_CONTENIDO (packages never import features/)
const TANDA = 32, TANDA_MS = 350;                    // pieces sent at once and the pause after them: under the intent's rate
const CONTENIDO_ESPERA_MS = 8000;
export const FORMATOS_CONTENIDO = ["pnj", "mision", "cosa", "secuencia"] as const;

/** One more line for the server's `instructions` when these tools are plugged in. */
export const INSTRUCCIONES_CONTENIDO = "With permission to build you can write people and adventures: «ver_contenido» (it also gives each format's schema), «validar_contenido», «aplicar_contenido» and «deshacer_contenido».";

type OpcionesContenido = { /** The public JSON Schema of a format (schemas/<formato>@1.schema.json), or null when this bridge does not have it. */ esquema?: (formato: string) => string | null };
type Respuesta = { ok: boolean; motivo: string; cambiados: string[]; total: number; problemas: { ruta: string; arreglo: string }[]; escritos?: { ruta: string; tuyo: boolean }[]; delMundo?: string[] };
type Esquema = HerramientaMcp["inputSchema"];
const obj = (properties: Esquema["properties"], required: string[] = []): Esquema => ({ type: "object", properties, required, additionalProperties: false });

/** A text in pieces of at most TROZO bytes, never through the middle of a character. */
export function enTrozos(texto: string): string[] {
  const out: string[] = [], enc = new TextEncoder();
  let t = "", n = 0;
  for (const ch of texto) { const b = enc.encode(ch).length; if (n + b > TROZO) { out.push(t); t = ""; n = 0; } t += ch; n += b; }
  if (t) out.push(t);
  return out;
}

let siguiente = 0;
/** Send one request and wait for the world's answer (its pieces come first, then `contenidoDicho`). */
async function pedir(p: PuertaMundo, accion: "ver" | "validar" | "aplicar" | "deshacer", paquete: string | null, senal?: AbortSignal): Promise<Respuesta | null> {
  await p.dentro(senal);
  const trozos = paquete === null ? [] : enTrozos(paquete);
  if (trozos.length > TROZOS_MAX) throw new ErrorHerramienta("CAMPO_MAL_PUESTO", T`I did not send it: the package is over ${(TROZO * TROZOS_MAX) / 1024} kB. Split it into several.`);
  if (accion === "aplicar" || accion === "deshacer") { const freno = p.freno(); if (freno) throw freno; }
  return p.enFila(async () => {
    const c = await p.dentro(senal), dormida = accion === "ver" || accion === "validar" ? null : p.dormida();
    if (dormida) throw dormida;
    if (!c.s.features.catalog?.features.some((f) => f.id === "misiones" && f.intents.some((i) => i.name === "contenido"))) throw new ErrorHerramienta("RECHAZADO_POR_EL_MUNDO", T("This world has no adventures to write, or its engine is an earlier version."));
    const op = (siguiente = (siguiente % 65535) + 1), partes: string[] = [];
    let dicho: Msg | null = null;
    const oye = (f: string, evento: string, m: Msg): void => {
      if (f !== "misiones" || Number(m.op) !== op) return;
      if (evento === "contenidoTexto") partes[Number(m.n)] = String(m.texto);
      else if (evento === "contenidoDicho") dicho = m;
    };
    const mandar = (verbo: string, m: Msg) => { const r = c.hacer("misiones", verbo, m); if (!r.ok) throw new ErrorHerramienta("CAMPO_MAL_PUESTO", T`I did not send it: ${limpia(r.why, 300)}`); };
    p.oyentes.add(oye);
    try {
      for (const [n, texto] of trozos.entries()) {
        if (n && n % TANDA === 0) await new Promise((ok) => setTimeout(ok, TANDA_MS));
        if (senal?.aborted) return null; // cancelled before the order went out: nothing was asked
        mandar("contenidoTrozo", { op, n, texto });
      }
      mandar("contenido", { op, accion, trozos: trozos.length });
      const fin = performance.now() + CONTENIDO_ESPERA_MS;
      while (!dicho && performance.now() < fin && !senal?.aborted && p.cuerpo() === c) await new Promise((ok) => setTimeout(ok, 25));
    } finally { p.oyentes.delete(oye); }
    if (senal?.aborted) return null;
    const d = dicho as Msg | null;
    if (!d) throw new ErrorHerramienta("SIN_CONFIRMAR", T("I sent it, but the world has not answered: I do not know whether it was done. Check with «ver_contenido» before repeating."));
    let detalle: Partial<Respuesta> = {};
    try { detalle = JSON.parse(partes.slice(0, Number(d.partes)).join("")) as Partial<Respuesta>; } catch { /* the answer itself (ok, motivo) is enough */ }
    return { ...detalle, ok: d.ok === true, motivo: String(d.motivo), cambiados: detalle.cambiados ?? [], problemas: detalle.problemas ?? [], total: detalle.total ?? 0 };
  });
}

const lineasProblemas = (r: Respuesta): string[] => [...r.problemas.map((x) => `- ${limpia(x.ruta, 160)} → ${limpia(x.arreglo, 400)}`), ...(r.total > r.problemas.length ? [T`- and ${r.total - r.problemas.length} more`] : [])];
const lineasRutas = (rs: readonly string[]): string[] => rs.map((x) => `- ${limpia(x, 60)}`);
/** A no of the world: its reason and every problem, as material. */
function rechazo(r: Respuesta): never {
  throw new ErrorHerramienta(r.total ? "CAMPO_MAL_PUESTO" : "RECHAZADO_POR_EL_MUNDO", T`The world did not do it and everything stays as it was. Its reason${r.total ? T(", and each problem with its path and how to fix it") : ""}:\n${material([limpia(r.motivo, 220), ...lineasProblemas(r)])}`);
}

export function herramientasContenido(o: OpcionesContenido = {}): (p: PuertaMundo) => HerramientaMcp[] {
  const paquete = {
    ficheros: { type: "object", description: T("the files you write, by their path: {\"pnj/ana.json\": {…}, \"misiones/el-farol.json\": {…}, \"cosas/farol.json\": {…}}. The id inside is the file name. The schemas: «ver_contenido» {formato}") },
    quitar: { type: "array", items: { type: "string", maxLength: 50 }, description: T("paths you remove, among those you wrote") },
  };
  const texto = (a: Record<string, unknown>) => JSON.stringify({ ...(a.ficheros !== undefined ? { ficheros: a.ficheros } : {}), ...(a.quitar !== undefined ? { quitar: a.quitar } : {}) });
  return (p) => [
    {
      name: "ver_contenido", annotations: { readOnlyHint: true, openWorldHint: false }, description: T("The people, adventures and things the world has: the paths of its own adventure (not touched from here) and the ones AIs have written (which are yours). With {formato}, the JSON schema of that file: look at it before writing."),
      inputSchema: obj({ formato: { type: "string", enum: [...FORMATOS_CONTENIDO], description: T("pnj (a person and their dialogue), mision (an adventure by steps), cosa (something you take or use) or secuencia") } }),
      ejecutar: async (a, senal) => {
        if (a.formato !== undefined) {
          const e = o.esquema?.(String(a.formato)) ?? null;
          if (e === null) throw new ErrorHerramienta("ARGUMENTOS", T("This bridge does not carry the schemas. Write the file and use «validar_contenido»: it says each problem and how to fix it."));
          return e;
        }
        const r = await pedir(p, "ver", null, senal);
        if (!r) return "";
        if (!r.ok) rechazo(r);
        const mios = (r.escritos ?? []).filter((x) => x.tuyo), otros = (r.escritos ?? []).filter((x) => !x.tuyo);
        return T`What there is:\n${material([`Tuyo (${mios.length}):`, ...lineasRutas(mios.map((x) => x.ruta)), T`By other AIs (${otros.length}):`, ...lineasRutas(otros.map((x) => x.ruta)), T`From the world's own adventure (${(r.delMundo ?? []).length}):`, ...lineasRutas(r.delMundo ?? [])])}`;
      },
    },
    {
      name: "validar_contenido", annotations: { readOnlyHint: true, openWorldHint: false }, description: T("Check a package of people, adventures and things WITHOUT changing anything: the world looks at all of it, together with what it already has, and says each problem with its path and how to fix it."),
      inputSchema: obj(paquete),
      ejecutar: async (a, senal) => {
        const r = await pedir(p, "validar", texto(a), senal);
        if (!r) return "";
        if (r.ok) return T`It is fine and I changed nothing. With «aplicar_contenido» this would change:\n${material(lineasRutas(r.cambiados))}`;
        if (!r.total) rechazo(r);
        return T`I changed nothing. ${r.total} things to fix:\n${material(lineasProblemas(r))}`;
      },
    },
    {
      name: "aplicar_contenido", annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }, description: T("Put people, adventures and things into the world, all or nothing. Others' content is untouched. Changing an adventure's steps restarts it. Removed with «deshacer_contenido»."),
      inputSchema: obj(paquete),
      ejecutar: async (a, senal) => {
        const r = await pedir(p, "aplicar", texto(a), senal);
        if (!r) return "";
        if (!r.ok) rechazo(r);
        return r.cambiados.length ? T`Put into the world:\n${material(lineasRutas(r.cambiados))}\nIf needed, «deshacer_contenido» removes it.` : T("Nothing was different: the world was already like that.");
      },
    },
    {
      name: "deshacer_contenido", annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }, description: T("Undo your last change made with «aplicar_contenido», whole. Repeat to go further back. If someone changed the same afterwards, it does not touch it and tells you."),
      inputSchema: obj({}),
      ejecutar: async (_a, senal) => {
        const r = await pedir(p, "deshacer", null, senal);
        if (!r) return "";
        if (!r.ok) rechazo(r);
        return montar(T("Undone. Back to how they were:"), lineasRutas(r.cambiados));
      },
    },
  ];
}
