// verbos-mcp (A07-M5): the two generic MCP tools, `verbos` (every intent of the world's catalog) and `hacer` (ask for one). They plug into the bridge
// with its option `mas: herramientasVerbos` and work through PuertaMundo: same brakes, same queue, same body. The server decides every request.
// Apart from mcp-mundo.ts on purpose: the bundle for hosts that are not Node (puente-neutral.ts) has an upload budget and does not carry them.
import { T } from "./fuente.ts";
import type { Msg } from "../../feature/src/index.ts";
import { buscarPieza, buscarVerbo, declarado, esRechazo, eventoVisto, lineasCambios, lineasEventos, listarVerbos, revisarCampos } from "./catalogo-ia.ts";
import type { EventoVisto } from "./catalogo-ia.ts";
import { herramientasCuerpo } from "./cuerpo-mcp.ts";
import { conCuidado } from "./cuidado-antiguo.ts";
import type { Cuerpo } from "./index.ts";
import { ErrorHerramienta } from "./mcp.ts";
import type { HerramientaMcp } from "./mcp.ts";
import type { PuertaMundo } from "./mcp-mundo.ts";
import { ALCANCE_M } from "./obra.ts";
import { f1, limpia, material } from "./percepcion.ts";

const HACER_ESPERA_MS = 3000; // `hacer`: how long it waits for the world's answer
const HACER_REPOSO_MS = 250;         // …and, once it has one, how long without another before it is told (an answer can come in several events)

/** One more line for the server's `instructions` when these tools are plugged in. */
export const INSTRUCCIONES_VERBOS = "If no other tool does what you are after (a wire, switching a piece on, the environment…), «verbos» says everything this world can do and «hacer» asks for it.";

type Esquema = HerramientaMcp["inputSchema"];
const obj = (properties: Esquema["properties"], required: string[] = []): Esquema => ({ type: "object", properties, required, additionalProperties: false });

/** The reach the build tools keep, for the other intents about placed objects: one it sees, and nothing beyond ALCANCE_M. */
function alcanceObjeto(c: Cuerpo, campos: Msg): void {
  if (campos.id === undefined) return;
  const v = c.s.features.stateOf("objetos").get(String(campos.id)), me = c.posicion();
  if (!v) throw new ErrorHerramienta("NO_VEO_OBJETO", T`I did not send it: I see no object «${limpia(String(campos.id), 20)}».`);
  const d = Math.hypot(Number(v.x) - me.x, Number(v.z) - me.z);
  if (d > ALCANCE_M) throw new ErrorHerramienta("DEMASIADO_LEJOS", T`I did not send it: that object is ${f1(d)} m away, and I reach ${ALCANCE_M} m at most.`);
}

/** `hacer` (A07-M5): any intent of the world's catalog, by name. What is wrong is said before anything leaves; what has its own tool or cannot be taken
 * back does not slip through here (catalogo-ia.ts); the server decides the rest, as for a person, and its own words come back. It never says «done»: it
 * says what the world answered, or that it did not. It takes its turn with the build calls, so one answer is never read as another's. */
async function hacerVerbo(p: PuertaMundo, a: Record<string, unknown>, senal?: AbortSignal): Promise<string> {
  const c0 = await p.dentro(senal), pieza = String(a.pieza).trim(), verbo = String(a.verbo).trim(), n = `${pieza}.${verbo}`;
  const campos = (a.campos ?? {}) as Msg;
  if (typeof campos !== "object" || Array.isArray(campos)) throw new ErrorHerramienta("CAMPO_MAL_PUESTO", T("I will not do it: «campos» has to be a JSON object with the verb's fields."));
  const e = buscarVerbo(conCuidado(c0.s.features.catalog!), pieza, verbo);
  if (typeof e === "string") throw new ErrorHerramienta("VERBO_DESCONOCIDO", e);
  const { reserved, peopleOnly, confirm, wholeEntry } = e;
  if (reserved?.tool) throw new ErrorHerramienta("OTRA_HERRAMIENTA", T`Not this way: «${n}» has its own tool, «${limpia(reserved.tool, 40)}», which checks what is needed.`);
  if (reserved) throw new ErrorHerramienta("RESERVADO", T`«${n}» is not for you: ${declarado(reserved.why!)}.`);
  const revisar = (c: Cuerpo) => {
    const actual = wholeEntry ? c.s.features.stateOf(pieza).get(wholeEntry.key ?? String(campos[wholeEntry.keyField!])) : undefined;
    const r = revisarCampos(e, campos, actual);
    if (!r.ok) throw new ErrorHerramienta("CAMPO_MAL_PUESTO", T`I did not send it: ${r.problemas.slice(0, 4).join("; ").slice(0, 440)}${r.problemas.length > 4 ? T`; and ${r.problemas.length - 4} more` : ""}.`);
    if (wholeEntry && r.defecto.length) throw new ErrorHerramienta("CAMPO_MAL_PUESTO", T`I did not send it: «${n}» changes the whole entry and right now I cannot see how it is. Check it is near, or give all its fields.`);
    return r;
  };
  revisar(c0);
  if (peopleOnly && campos[peopleOnly.field] === peopleOnly.value) throw new ErrorHerramienta("RESERVADO", T`I did not send it: ${declarado(peopleOnly.why)}.`);
  if (confirm && a.confirmar !== true) throw new ErrorHerramienta("FALTA_CONFIRMAR", T`I did not send it: «${n}» ${declarado(confirm)}.`);
  const freno = p.freno();
  if (freno) throw freno;
  return p.enFila(async () => {
    if (pieza === "objetos") { await p.dentro(senal); await p.obra()?.esperarPaso(); await p.obra()?.preguntarPorLaPerdida(); } // its answers come by the same events as the build tools'
    const c = await p.dentro(senal);
    const dormida = p.dormida();
    if (dormida) throw dormida;
    if (pieza === "objetos") alcanceObjeto(c, campos);
    const f = buscarPieza(c.s.features.catalog!, pieza), r = revisar(c); // again: the connection and the state can change while it waits its turn
    if (typeof f === "string") throw new ErrorHerramienta("VERBO_DESCONOCIDO", f);
    const antes = new Map(c.s.features.stateOf(pieza)), vistos: EventoVisto[] = [];
    let ultimo = 0;
    const oye = (feature: string, evento: string, m: Msg): void => {
      if (feature !== pieza) return;
      const v = eventoVisto(f, evento, m, c.entidad);
      vistos.push(v);
      if (!v.ajeno) ultimo = performance.now();
    };
    p.oyentes.add(oye);
    try {
      const s = c.hacer(pieza, verbo, r.msg);
      if (!s.ok) throw new ErrorHerramienta("CAMPO_MAL_PUESTO", T`I did not send it: ${limpia(s.why, 300)}`);
      const fin = performance.now() + HACER_ESPERA_MS;
      while (performance.now() < fin && !senal?.aborted && p.cuerpo() === c && !vistos.some(esRechazo) && !(ultimo && performance.now() - ultimo > HACER_REPOSO_MS)) await new Promise((ok) => setTimeout(ok, 25));
    } finally { p.oyentes.delete(oye); }
    if (senal?.aborted) return ""; // not answered
    const no = vistos.find(esRechazo);
    if (no) throw new ErrorHerramienta("RECHAZADO_POR_EL_MUNDO", T`The world did not do it. Its reason:\n${material([limpia(String(no.msg.motivo), 220)])}`);
    const cambios = p.cuerpo() === c ? lineasCambios(antes, c.s.features.stateOf(pieza)) : [];
    const nota = r.defecto.length ? T`\nWhat you did not say took its default value: ${r.defecto.join(", ").slice(0, 300)}.` : r.conservados.length ? T`\nWhat you did not say stays as it was (${r.conservados.length} fields).` : "";
    if (!ultimo) {
      const visto = [...lineasEventos(f, vistos), ...cambios];
      throw new ErrorHerramienta("SIN_CONFIRMAR", p.cuerpo() !== c ? T`I sent «${n}», but the connection dropped before the world answered: I do not know whether it was done.`
        : T`I sent «${n}», but the world has not answered in ${HACER_ESPERA_MS / 1000} s: I do not know whether it was done.${visto.length ? T` In that time, in «${pieza}» (it may be yours or someone else's):\n${material([limpia(visto.slice(0, 2).join(" "), 160)])}` : ""}`);
    }
    return T`Sent «${n}». This is what the world answered (read it: it says whether it was done):\n${material([...lineasEventos(f, vistos), ...cambios])}${nota}`;
  });
}

export function herramientasVerbos(p: PuertaMundo): HerramientaMcp[] {
  return [
    ...herramientasCuerpo(p),
    {
      name: "verbos", annotations: { readOnlyHint: true, openWorldHint: false }, description: T("Everything this world can do, besides your other tools: create a wire, switch a piece on, change the environment, put water or fire… Nothing: index of pieces. {pieza}: its verbs, fields, limits and your permission. {texto}: verbs about that. Then do it with «hacer»."),
      inputSchema: obj({ pieza: { type: "string", maxLength: 40, description: T("a piece from the index, e.g. disparadores") }, texto: { type: "string", maxLength: 60, description: T("words to look for in the verbs and their fields, e.g. cable") } }),
      ejecutar: async (a, senal) => {
        const c = await p.dentro(senal), catalogo = c.s.features.catalog!, dicha = String(a.pieza ?? "").trim();
        const pieza = dicha ? buscarPieza(catalogo, dicha) : undefined;
        if (typeof pieza === "string") throw new ErrorHerramienta("VERBO_DESCONOCIDO", pieza);
        return listarVerbos(catalogo, { pieza, texto: String(a.texto ?? ""), permisos: p.permisos, construir: p.puedeConstruir(), interruptores: c.s.features.stateOf("funciones") });
      },
    },
    {
      name: "hacer", annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }, description: T`Ask the world for any verb of «verbos»: {pieza, verbo, campos}. Look at it first with «verbos» {pieza}: it says its fields. The server decides whether you may, as with a person. It returns what the world answers (or its reason if it says no), or that it did not answer within ${HACER_ESPERA_MS / 1000} s. To speak, place, move, remove, undo and for gestures use their tools. What cannot be undone asks for {confirmar: true}: first ask the person you work for.`,
      inputSchema: obj({
        pieza: { type: "string", maxLength: 40, description: T("the piece, as «verbos» writes it (e.g. disparadores)") }, verbo: { type: "string", maxLength: 40, description: T("the verb of that piece (e.g. crearDisparador)") },
        campos: { type: "object", description: T("the verb's fields, with the names and types «verbos» says") },
        confirmar: { type: "boolean", description: T("true to ask for something that cannot be undone. It is not the yes: the world then asks a person") },
      }, ["pieza", "verbo"]),
      ejecutar: (a, senal) => hacerVerbo(p, a, senal),
    },
  ];
}
