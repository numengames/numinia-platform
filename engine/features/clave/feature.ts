// clave — declaration: a question with a written answer, checked on the server against salted hashes kept in the world.
// A world turns it on with `entorno/claves.json` (docs/extender/clave.md); no file = nothing is asked and nothing costs.
// Two doors use the same check: a dialogue option (`responde`, features/misiones) and a lock of method `palabra`
// (features/cerradura). The answers are NEVER in clear in the world's files, in `state`, in a card or in a message.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";
import { RESPUESTA_MAX_BYTES } from "./normalizar.ts";

export const SCHEMA_CLAVES = "numinia-engine/claves@1";
/** Most claves one world lists, longest question line (bytes). */
export const CLAVES_MAX = 32, PREGUNTA_MAX = 200, HUELLAS_MAX = 16;
/** Wrong tries in a row before the wait, and the wait (per person, per clave). */
export const INTENTOS_MAX = 5, ESPERA_S = 10;

const ID = { kind: "text", maxBytes: 16 } as const;
const PREGUNTA = { kind: "text", maxBytes: PREGUNTA_MAX, default: "" } as const;
export const ID_CLAVE = /^[a-z0-9-]{1,16}$/;

export const clave = defineFeature({
  id: "clave",
  entrada: { via: "interruptor", donde: "Features › Questions" },
  encendido: "funciones",
  version: 1,
  level: "base",
  describe: "Una pregunta con respuesta escrita: la persona teclea y el servidor compara con huellas con sal guardadas en el mundo (entorno/claves.json), nunca con la respuesta en claro. Dos puertas: una opción de diálogo (`responde`) y una cerradura de método `palabra`. Tras 5 fallos seguidos, 10 s de espera por persona.",
  state: {
    describe: "Una entrada por clave (clave = su id): la pregunta en español (es) y en inglés (en). Es texto del mundo; nunca lleva la respuesta, ni cuántas letras tiene, ni su huella.",
    fields: { es: PREGUNTA, en: PREGUNTA },
  },
  intents: {
    responder: {
      describe: `Responder con una palabra o frase (hasta ${RESPUESTA_MAX_BYTES} bytes) a la pregunta de una clave. El servidor ignora acentos, mayúsculas, espacios y signos, compara con las huellas y avisa si acertaste; nunca dice la solución ni cuántas letras tiene. Tras 5 fallos seguidos, espera 10 s.`,
      spoken: "responder con una palabra",
      fields: explica({ id: ID, texto: { kind: "text", maxBytes: RESPUESTA_MAX_BYTES } }, { id: "id de la clave (su clave en el estado)", texto: "tu respuesta; no cuentan acentos ni mayúsculas; un signo vale un espacio y varios espacios valen uno" }),
      rate: { perSecond: 1, burst: 4 },
    },
  },
  events: {
    acierto: { describe: "Tu respuesta era la correcta (solo a ti). Lo que sigue (la conversación avanza, la cerradura se abre) lo cuenta quien usa la clave.", fields: { id: ID }, announce: { text: "Correct.", sound: "exito", importance: 1 } },
    fallo: { describe: "Tu respuesta no era (solo a ti). aviso dice «no es» o, tras varios fallos, cuánto esperar; esperaS = 0 si puedes volver a intentarlo ya. Nunca da pistas de la solución.", fields: { id: ID, aviso: { kind: "text", maxBytes: 120 }, esperaS: { kind: "int", min: 0, max: 60, default: 0 } }, announce: { text: "{aviso}", sound: "error", importance: 1 } },
    rechazado: { describe: "Lo que pediste no se hizo, y por qué (no hay esa clave, respuesta vacía…).", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    acertado: { describe: "Solo para el servidor: la persona `quien` (la entidad) acertó la clave `id`. Las misiones (opción `responde`) y las cerraduras (método `palabra`) lo oyen.", fields: { id: ID, quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" },
    senal: { describe: "Solo para el servidor: al acertar una clave se dispara al cable la señal «clave-<id>» (quien = la persona). Los disparadores la oyen como cualquier señal.", fields: { senal: { kind: "text", maxBytes: 32 }, quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" },
    fallado: { describe: "Solo para el servidor: la persona `quien` falló la clave `id` (cuenta para la espera). Las misiones lo oyen para llevar a `ir_fallo`.", fields: { id: ID, quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" },
  },
});

export type ClaveFichero = { id: string; es: string; en: string; hash: string[] };
export type Problema = { path: string; message: string };
const PLANTILLA = '{ "schema": "numinia-engine/claves@1", "claves": [{ "id": "guide", "pregunta": { "es": "…", "en": "…" }, "hash": ["s1$2000$<sal>$<huella>"] }] } (las huellas: node tools/clave-hash.mjs)';
const SELLO = /^s1\$[0-9]{1,6}\$[0-9a-f]{32}\$[0-9a-f]{64}$/;
const bytes = (t: string) => new TextEncoder().encode(t).length;

/** Read entorno/claves.json. A wrong line is left out WITH its reason; the rest is used. A clear answer in `hash` is refused (it would travel in the zip). */
export function leerClaves(crudo: unknown): { valor: ClaveFichero[]; problemas: Problema[] } {
  const problemas: Problema[] = [], valor: ClaveFichero[] = [];
  if (crudo === undefined || crudo === null) return { valor, problemas };
  if (typeof crudo !== "object" || Array.isArray(crudo)) return { valor, problemas: [{ path: "claves", message: `claves.json es un objeto: ${PLANTILLA}` }] };
  const o = crudo as { schema?: unknown; claves?: unknown };
  if (o.schema !== undefined && o.schema !== SCHEMA_CLAVES) problemas.push({ path: "claves.schema", message: `el esquema es "${SCHEMA_CLAVES}"` });
  if (o.claves !== undefined && !Array.isArray(o.claves)) return { valor, problemas: [...problemas, { path: "claves.claves", message: `una lista de claves: ${PLANTILLA}` }] };
  const vistos = new Set<string>();
  for (const [i, c] of (Array.isArray(o.claves) ? o.claves : []).entries()) {
    const path = `claves.claves[${i}]`, e = c as Record<string, unknown>;
    if (!e || typeof e !== "object" || Array.isArray(e)) { problemas.push({ path, message: "cada clave es un objeto" }); continue; }
    const id = String(e.id ?? "");
    if (!ID_CLAVE.test(id)) { problemas.push({ path: `${path}.id`, message: "un id de 1 a 16 letras minúsculas, cifras o guiones" }); continue; }
    if (vistos.has(id)) { problemas.push({ path: `${path}.id`, message: `«${id}» está repetido` }); continue; }
    const q = (e.pregunta ?? {}) as Record<string, unknown>;
    const es = typeof q.es === "string" ? q.es.trim() : "", en = typeof q.en === "string" ? q.en.trim() : "";
    if (!es && !en) { problemas.push({ path: `${path}.pregunta`, message: 'la pregunta: { "es": "…", "en": "…" } (al menos una; la otra se rellena con ella)' }); continue; }
    if (bytes(es) > PREGUNTA_MAX || bytes(en) > PREGUNTA_MAX) { problemas.push({ path: `${path}.pregunta`, message: `la pregunta cabe en ${PREGUNTA_MAX} bytes por idioma` }); continue; }
    const hash = e.hash;
    if (!Array.isArray(hash) || hash.length < 1 || hash.length > HUELLAS_MAX) { problemas.push({ path: `${path}.hash`, message: `una lista de 1 a ${HUELLAS_MAX} huellas (se acepta cualquiera): node tools/clave-hash.mjs las hace` }); continue; }
    const malo = hash.findIndex((h) => typeof h !== "string" || !SELLO.test(h));
    if (malo >= 0) { problemas.push({ path: `${path}.hash[${malo}]`, message: "no es una huella «s1$rondas$sal$huella»: las respuestas no van en claro en el mundo; hágalas con node tools/clave-hash.mjs" }); continue; }
    if (valor.length >= CLAVES_MAX) { problemas.push({ path, message: `como mucho ${CLAVES_MAX} claves por mundo` }); break; }
    vistos.add(id);
    valor.push({ id, es: es || en, en: en || es, hash: hash as string[] });
  }
  return { valor, problemas };
}
