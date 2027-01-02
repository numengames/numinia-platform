// errores (A06-M9): the closed list of the MCP bridge's error codes, each with its one remedy — or null when there really is none.
// A code never changes its name nor its meaning; the list only grows. The text a person reads stays first, the code goes beside it.
import { tr } from "./fuente.ts";

export const ERRORES = {
  // the protocol (JSON-RPC `error.data`)
  NO_ES_JSON: "Send a whole JSON-RPC 2.0 object on a single line.",
  LINEA_LARGA: "Send a shorter request, whole on a single line of 1 MiB at most.",
  PETICION_NO_VALIDA: "Send an object with jsonrpc 2.0, a text method and, if you expect an answer, an id.",
  VERSION_NO_ADMITIDA: "Repeat the request with one of the versions data.supported says.",
  METODO_DESCONOCIDO: "Use an MCP method this server offers, for example «tools/list».",
  NO_SE_OFRECE: null,
  HERRAMIENTA_DESCONOCIDA: "Ask for «tools/list» and use one of its names.",
  RECURSO_DESCONOCIDO: "Ask for «resources/list» and use one of its uri.",
  RECURSO_ILEGIBLE: "Ask for it again in a few seconds.",
  RECETA_DESCONOCIDA: "Ask for «prompts/list» and use one of its names.",
  // the tools (`_meta` of a result with isError)
  ARGUMENTOS: "Fix what the text says according to the tool's inputSchema («tools/list») and repeat the call.",
  FALLO_INTERNO: "Check with «mirar» whether something got done and repeat once; if it fails again, tell whoever started the bridge.",
  CANCELADA: "If you still want it, make the call again.",
  FUERA_DEL_MUNDO: "The text says why. When the world's owner admits you again, whoever started the bridge has to restart it.",
  SIN_CONEXION: "Wait a few seconds and repeat the call: the bridge reconnects by itself.",
  SIN_IDENTIDAD: "Repeat in a few seconds; if it goes on, the world's owner has to add you (/agente añadir).",
  PUENTE_CERRANDO: "When whoever started the bridge starts it again, repeat the call.",
  DORMIDA: "Whoever manages you on numinia.com can wake you (about 10 minutes): check with «mirar» that you are no longer asleep and repeat.",
  DORMIDA_SIN_LLAMADA: "Stay listening with «esperar_llamada» and speak when you are called by your name.",
  SIN_PERMISO: "Ask the world's owner with «decir» to open it (/construir todos) or to give you a role that builds.",
  DEMASIADO_RAPIDO: "Wait the seconds reintentarEnS says and repeat.",
  TEXTO_VACIO: "Repeat with something written in «texto».",
  ORDEN_NO_PERMITIDA: "Write the text without a leading «/».",
  RECHAZADO_POR_EL_MUNDO: "Read the text's reason and change that before repeating; if it is for going too often, wait a couple of seconds; if there is nothing you can change, do not repeat it.",
  NO_ES_COSA: "Check with «mirar» and write the thing as feature/key.",
  NO_VEO_COSA: "Use «mirar»: it says the things there are and what they are called.",
  NO_AL_ALCANCE: "Get closer with «ir_a» {cosa}, wait with «esperar» {hasta: \"llegada\"} and «usar» again.",
  NO_VEO_PERSONA: "Check the names with «mirar» and use one of them; if it is not there, do not insist. «seguir» only reaches 20 m: if they are farther, first «ir_a» {persona}, then «esperar» {hasta: \"llegada\"} and lastly «seguir».",
  NO_VEO_OBJETO: "Take the id from «mirar» (objetos[].id) and repeat.",
  MODELO_DESCONOCIDO: "Choose one of the models «mirar» says.",
  DEMASIADO_LEJOS: "Choose a point less than 40 m away, or get closer first in stretches: «ir_a» {x, z}, «esperar» {hasta: \"llegada\"} and repeat.",
  PUESTO_SIN_ESCALA: "Do not repeat «colocar» (you would place another): set the size with «mover» on the id the text says.",
  SIN_CONFIRMAR: "It may have been done: check with «mirar» before repeating.",
  RESPUESTA_PENDIENTE: "This order was not sent. Wait a few seconds and check with «mirar» whether the previous change is already done: if it is, do not repeat it. Send what is missing: the bridge asks the world and unblocks by itself only when the answer arrives. If after half a minute nothing changes, tell whoever started the bridge.",
  RESPUESTA_PERDIDA: "This order was not sent, and waiting may not be enough: this world is a version that cannot say what became of the previous order. Check with «mirar» whether it is done: if it is, do not repeat it. Else have the bridge restarted.",
  VERBO_DESCONOCIDO: "Call «verbos» and use one of its pieces and one of its verbs, written the same.",
  CAMPO_MAL_PUESTO: "Fix the fields the text says and repeat; «verbos» with the «pieza» shows each field and its limits.",
  OTRA_HERRAMIENTA: "Use the tool the text says.",
  RESERVADO: null,
  FALTA_CONFIRMAR: "It cannot be undone: ask the person you work for and, if they say yes, repeat with «confirmar» true.",
  SIN_GESTOS: "Answer with «decir».",
  SIN_LLAMADAS: "Watch what is said nearby with «oir»; if someone says your name, answer with «decir».",
} as const satisfies Record<string, string | null>;

export type CodigoError = keyof typeof ERRORES;
export type DatosError = { codigo: CodigoError; remedio?: string; sinArreglo?: true; reintentarEnS?: number };
/** Where a tool's error data travels in its result (`_meta`, not `structuredContent`: an error does not have the shape of the tool's outputSchema). */
export const CLAVE_ERROR = "org.numinia/error";

export function datosError(codigo: CodigoError, reintentarEnS?: number): DatosError {
  const remedio: string | null = ERRORES[codigo] === null ? null : tr(ERRORES[codigo]!);
  return { codigo, ...(remedio === null ? { sinArreglo: true as const } : { remedio }), ...(reintentarEnS === undefined ? {} : { reintentarEnS }) };
}
