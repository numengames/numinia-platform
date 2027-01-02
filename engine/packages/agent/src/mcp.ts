// mcp (ADR-080): the small part of the Model Context Protocol an agent's tools need, by hand (no dependency): JSON-RPC
// 2.0 over newline-delimited JSON (stdin → requests, stdout → answers; logs only to stderr). Methods: resources/list + resources/read
// (only when the server was given resources), prompts/list + prompts/get (only when it was given recipes), notifications/cancelled
// Two eras, chosen request by request (modelcontextprotocol.io/specification/2026-07-28/basic/versioning):
// - 2026-07-28: no handshake; each request says its version and client capabilities in `params._meta`; server/discover;
//   every result carries `resultType` and serverInfo, lists and reads carry `ttlMs`/`cacheScope`; no initialize, no ping.
// - 2025-11-25 and older: initialize (echoes a handshake version we speak, else the newest of them; capabilities
//   {tools: {}}, serverInfo, instructions), notifications/initialized, ping.
// (the tools/call with that id gets an aborted signal and no response; what it had already done stays done), ping,
// tools/list (each tool with its `annotations` when it has them; a tool with data also lists its `outputSchema`), tools/call (that tool answers
// `structuredContent` next to the text). A tool that fails answers a result with isError: true and a short text — it never crashes
// the server; an unknown tool is a JSON-RPC error (-32602), an unknown method -32601. Every error carries a code and a remedy of the
// closed list (errores.ts): in `error.data`, or in the result's `_meta` (and after its text) when a tool fails or its arguments are bad.
import { T, tr, frases, enIdioma } from "./fuente.ts";
import type { Readable, Writable } from "node:stream";
import { CLAVE_ERROR, datosError } from "./errores.ts";
import type { CodigoError } from "./errores.ts";

const VERSION_MODERNA = "2026-07-28"; // per-request `_meta`, no handshake
const VERSIONES_INICIALIZE = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const; // the ones `initialize` negotiates
export const VERSIONES_MCP = [VERSION_MODERNA, ...VERSIONES_INICIALIZE] as const; // newest first
const META = "io.modelcontextprotocol/";
/** Modern results a client may cache: they must say for how long (0 = ask again: tools and texts change with the world) and for whom. */
const CACHEABLES: readonly string[] = ["server/discover", "tools/list", "resources/list", "resources/read", "prompts/list"];
const LINEA_MAX = 1 << 20; // bytes of one request line

type Esquema = { type: "object"; properties: Record<string, Record<string, unknown>>; required?: string[]; additionalProperties?: boolean };
/** A readable thing the server offers besides tools (MCP `resources`): a text with a stable uri. */
export type RecursoMcp = { uri: string; name: string; description: string; mimeType: string; leer: () => Promise<string> | string };
/** MCP tool annotations (spec 2025-03-26+): hints a client uses to decide what needs a person's click. They are hints, never a guard:
 * the world's server still checks every action. */
export type AnotacionesMcp = { title?: string; readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
/** A ready recipe the server offers besides tools (MCP `prompts`): a named text an AI can ask for and follow, with no arguments. */
export type RecetaMcp = { name: string; description: string; texto: () => string };
/** What a tool with data answers: the text, and from the same instant the same facts as fields (MCP `structuredContent`). */
export type ResultadoMcp = { texto: string; datos: Record<string, unknown> };
export type HerramientaMcp = {
  name: string; description: string; inputSchema: Esquema; annotations?: AnotacionesMcp;
  /** Throw = an isError result with the message. `senal` aborts when the client cancels the call: a tool that waits or acts in
   * several steps must stop there (nothing it returns or throws after that is answered). */
  ejecutar: (args: Record<string, unknown>, senal?: AbortSignal) => Promise<string> | string;
  /** Only a tool that returns data: its JSON Schema (`outputSchema` in tools/list) and the call that answers text + data (`ejecutar` is its text alone). */
  outputSchema?: Record<string, unknown>; conDatos?: (args: Record<string, unknown>, senal?: AbortSignal) => Promise<ResultadoMcp> | ResultadoMcp;
  /** Only a tool that returns a picture: the text and, beside it, a PNG in base64 (an MCP `image` block). */
  conImagen?: (args: Record<string, unknown>, senal?: AbortSignal) => Promise<{ texto: string; png: string }>;
};

/** Arguments against a tool's schema (the subset we write: number/integer/string/boolean, enum, minimum/maximum,
 * maxLength, required, additionalProperties false). null = fine; otherwise what is wrong, in Spanish. */
export function comprobar(e: Esquema, args: unknown): string | null {
  if (!args || typeof args !== "object" || Array.isArray(args)) return T("the arguments go in a JSON object");
  const a = args as Record<string, unknown>;
  for (const r of e.required ?? []) if (a[r] === undefined) return T`«${r}» is missing`;
  for (const [k, v] of Object.entries(a)) {
    const p = e.properties[k];
    if (!p) { if (e.additionalProperties === false) return T`«${k}» is not an argument of this tool (they are: ${Object.keys(e.properties).join(", ") || "ninguno"})`; continue; }
    if (v === undefined || v === null) continue;
    const t = p.type;
    if ((t === "number" || t === "integer") && (typeof v !== "number" || !Number.isFinite(v) || (t === "integer" && !Number.isInteger(v)))) return T`«${k}» has to be ${t === "integer" ? "entero" : T("a number")}`;
    if (t === "string" && typeof v !== "string") return T`«${k}» has to be a text`;
    if (t === "boolean" && typeof v !== "boolean") return T`«${k}» has to be true or false`;
    if (Array.isArray(p.enum) && !p.enum.includes(v)) return T`«${k}» has to be one of: ${p.enum.join(", ")}`;
    if (typeof v === "number" && typeof p.minimum === "number" && v < p.minimum) return T`«${k}» goes from ${p.minimum}${typeof p.maximum === "number" ? ` a ${p.maximum}` : T(" upwards")}`;
    if (typeof v === "number" && typeof p.maximum === "number" && v > p.maximum) return T`«${k}» goes up to ${p.maximum}`;
    if (typeof v === "string" && typeof p.maxLength === "number" && [...v].length > p.maxLength) return T`«${k}»: at most ${p.maxLength} characters`;
  }
  return null;
}

type Peticion = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
const error = (id: unknown, code: number, message: string, codigo: CodigoError, extra?: Record<string, unknown>) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message, data: { ...extra, ...datosError(codigo) } } });
/** A tool's error: the text people read, then the code and its remedy (some clients only show the text); the same as data in `_meta`. */
function fallo(texto: string, codigo: CodigoError, reintentarEnS?: number) {
  const d = datosError(codigo, reintentarEnS);
  return { content: [{ type: "text", text: T`${texto}\nCode ${codigo}. ${d.remedio ? `Remedio: ${d.remedio}` : T("No fix from here.")}` }], isError: true, _meta: { [CLAVE_ERROR]: d } };
}

export class ServidorMcp {
  readonly nombre: string; readonly version: string; readonly instrucciones: string;
  private readonly herramientas: () => readonly HerramientaMcp[];
  private readonly recursos: (() => readonly RecursoMcp[]) | null;
  private readonly recetas: (() => readonly RecetaMcp[]) | null;
  private readonly log: (l: string) => void;
  /** The tools/call requests still running, by their id (a number and a text with the same digits are two ids). */
  private readonly enMarcha = new Map<unknown, AbortController>();
  constructor(o: { nombre: string; version: string; herramientas: () => readonly HerramientaMcp[]; recursos?: () => readonly RecursoMcp[]; recetas?: () => readonly RecetaMcp[]; instrucciones?: string; log?: (l: string) => void }) {
    this.nombre = o.nombre; this.version = o.version; this.herramientas = o.herramientas; this.recursos = o.recursos ?? null; this.recetas = o.recetas ?? null; this.instrucciones = o.instrucciones ?? "";
    this.log = o.log ?? (() => {});
  }

  /** One parsed message → its answer (null for a notification or a cancelled call). Never throws. */
  async atender(m: unknown): Promise<unknown> {
    if (Array.isArray(m)) { const r = (await Promise.all(m.map((x) => this.atender(x)))).filter((x) => x !== null); return r.length ? r : null; }
    if (!m || typeof m !== "object") return error(null, -32600, T("invalid JSON-RPC request"), "PETICION_NO_VALIDA");
    const p = m as Peticion, esNotificacion = !("id" in p);
    if (p.jsonrpc !== "2.0" || typeof p.method !== "string") return esNotificacion ? null : error(p.id, -32600, T("invalid JSON-RPC 2.0 request"), "PETICION_NO_VALIDA");
    const params = (p.params && typeof p.params === "object" ? p.params : {}) as Record<string, unknown>;
    if (esNotificacion) { // nothing to answer; a finished or unknown requestId is ignored
      if (p.method === "notifications/cancelled") this.enMarcha.get(params.requestId)?.abort();
      return null;
    }
    // The era of this request alone: nothing is remembered from earlier ones.
    const meta = (params._meta && typeof params._meta === "object" ? params._meta : {}) as Record<string, unknown>;
    const pedida = meta[`${META}protocolVersion`];
    if (pedida !== undefined && typeof pedida === "string" && !(VERSIONES_MCP as readonly string[]).includes(pedida))
      return error(p.id, -32022, T("protocol version not supported"), "VERSION_NO_ADMITIDA", { supported: [...VERSIONES_MCP], requested: pedida });
    const moderna = pedida === VERSION_MODERNA || p.method === "server/discover";
    const capacidades = meta[`${META}clientCapabilities`];
    if ((pedida !== undefined && typeof pedida !== "string") || (moderna && (pedida === undefined || !capacidades || typeof capacidades !== "object" || Array.isArray(capacidades))))
      return error(p.id, -32602, T`«${META}protocolVersion» or «${META}clientCapabilities» missing or wrong in params._meta`, "PETICION_NO_VALIDA");
    if (moderna && (p.method === "initialize" || p.method === "ping")) return error(p.id, -32601, T`«${p.method}» does not exist in ${VERSION_MODERNA}`, "METODO_DESCONOCIDO");
    const capabilities = { tools: {}, ...(this.recursos ? { resources: {} } : {}), ...(this.recetas ? { prompts: {} } : {}) };
    const serverInfo = { name: this.nombre, version: this.version };
    const instrucciones = this.instrucciones ? { instructions: frases(this.instrucciones) } : {};
    const ok = (result: Record<string, unknown>) => ({ jsonrpc: "2.0", id: p.id, result: !moderna ? result : {
      resultType: "complete", ...result, ...(CACHEABLES.includes(p.method as string) ? { ttlMs: 0, cacheScope: "private" } : {}),
      _meta: { ...(result._meta as Record<string, unknown> | undefined), [`${META}serverInfo`]: serverInfo },
    } });
    switch (p.method) {
      case "server/discover": return ok({ supportedVersions: [...VERSIONES_MCP], capabilities, ...instrucciones });
      case "initialize": {
        const quiere = String(params.protocolVersion ?? "");
        const version = (VERSIONES_INICIALIZE as readonly string[]).includes(quiere) ? quiere : VERSIONES_INICIALIZE[0];
        return ok({ protocolVersion: version, capabilities, serverInfo, ...instrucciones });
      }
      case "ping": return ok({});
      case "tools/list": return ok({ tools: this.herramientas().map(({ name, description, inputSchema, annotations, outputSchema }) => ({ name, description, inputSchema, ...(annotations ? { annotations } : {}), ...(outputSchema ? { outputSchema } : {}) })).map(enIdioma) });
      case "resources/list": return this.recursos ? ok({ resources: this.recursos().map(({ uri, name, description, mimeType }) => ({ uri, name, description: tr(description), mimeType })) }) : error(p.id, -32601, T("this server offers no resources"), "NO_SE_OFRECE");
      case "resources/read": {
        const r = this.recursos?.().find((x) => x.uri === params.uri);
        if (!r) return error(p.id, -32602, T`there is no resource «${String(params.uri).slice(0, 80)}»; resources/list says them`, "RECURSO_DESCONOCIDO");
        try { return ok({ contents: [{ uri: r.uri, mimeType: r.mimeType, text: await r.leer() }] }); } catch (e) { return error(p.id, -32603, String((e as Error)?.message ?? e).slice(0, 300), "RECURSO_ILEGIBLE"); }
      }
      case "prompts/list": return this.recetas ? ok({ prompts: this.recetas().map(({ name, description }) => ({ name, description: tr(description) })) }) : error(p.id, -32601, T("this server offers no recipes"), "NO_SE_OFRECE");
      case "prompts/get": {
        if (!this.recetas) return error(p.id, -32601, T("this server offers no recipes."), "NO_SE_OFRECE");
        const r = this.recetas().find((x) => x.name === params.name);
        if (!r) return error(p.id, -32602, T`there is no recipe «${String(params.name).slice(0, 40)}»; prompts/list says them`, "RECETA_DESCONOCIDA");
        return ok({ description: tr(r.description), messages: [{ role: "user", content: { type: "text", text: r.texto() } }] });
      }
      case "tools/call": {
        const h = this.herramientas().find((x) => x.name === params.name);
        if (!h) return error(p.id, -32602, T`there is no tool «${String(params.name).slice(0, 40)}»; tools/list says them`, "HERRAMIENTA_DESCONOCIDA");
        const args = (params.arguments ?? {}) as Record<string, unknown>;
        const mal = comprobar(h.inputSchema, args);
        if (mal) return ok(fallo(T`I will not do it: ${mal}.`, "ARGUMENTOS"));
        const corte = new AbortController(), senal = corte.signal;
        this.enMarcha.set(p.id, corte);
        try {
          if (h.conImagen) { const r = await h.conImagen(args, senal); return senal.aborted ? null : ok({ content: [{ type: "text", text: r.texto }, { type: "image", data: r.png, mimeType: "image/png" }] }); }
          if (!h.conDatos) { const text = await h.ejecutar(args, senal); return senal.aborted ? null : ok({ content: [{ type: "text", text }] }); }
          const r = await h.conDatos(args, senal);
          return senal.aborted ? null : ok({ content: [{ type: "text", text: r.texto }], structuredContent: r.datos });
        } catch (e) {
          if (senal.aborted) return null;
          const texto = String((e as Error)?.message ?? e).slice(0, (e as { largo?: number })?.largo ?? 500); // a long list of problems asks for more, not to be cut mid fence
          if (!(e instanceof ErrorHerramienta)) this.log(`[mcp] ${h.name}: fallo inesperado: ${texto}`);
          return ok(e instanceof ErrorHerramienta ? fallo(texto, e.codigo, e.reintentarEnS) : fallo(texto, "FALLO_INTERNO"));
        } finally { if (this.enMarcha.get(p.id) === corte) this.enMarcha.delete(p.id); }
      }
      default: return error(p.id, -32601, T`unknown method «${p.method.slice(0, 40)}»`, "METODO_DESCONOCIDO");
    }
  }

  /** Newline-delimited JSON on `entrada`, answers on `salida` (one line each, in the order they finish). */
  escuchar(entrada: Readable, salida: Writable): void {
    let resto = "";
    const escribir = (r: unknown) => { if (r !== null) salida.write(JSON.stringify(r) + "\n"); };
    entrada.setEncoding("utf8");
    entrada.on("data", (trozo: string) => {
      resto += trozo;
      if (resto.length > LINEA_MAX && !resto.includes("\n")) { resto = ""; escribir(error(null, -32700, T("line too long"), "LINEA_LARGA")); return; }
      let i: number;
      while ((i = resto.indexOf("\n")) >= 0) {
        const linea = resto.slice(0, i).trim(); resto = resto.slice(i + 1);
        if (!linea) continue;
        let m: unknown;
        try { m = JSON.parse(linea); } catch { escribir(error(null, -32700, T("that is not JSON"), "NO_ES_JSON")); continue; }
        void this.atender(m).then(escribir, (e) => this.log(`[mcp] ${String(e)}`));
      }
    });
  }
}

/** A tool's failure that is the world's answer (isError, logged nowhere): «no veo ese objeto», «el mundo no te deja». */
export class ErrorHerramienta extends Error {
  readonly codigo: CodigoError; readonly reintentarEnS: number | undefined;
  constructor(codigo: CodigoError, texto: string, reintentarEnS?: number) { super(texto); this.codigo = codigo; this.reintentarEnS = reintentarEnS; }
}
