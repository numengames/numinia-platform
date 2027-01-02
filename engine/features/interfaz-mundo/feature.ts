// interfaz-mundo — declaration (floating screens, layer 2). The world's owner fixes where the screens sit for everybody in THEIR world; the
// layer lives in the world's folder as `entorno/interfaz.json` (numinia-engine/interfaz-mundo@1, file over app; it travels in the world's zip with the
// rest of entorno/*.json). Who may: `mandar` (the administrator or an owner), checked by the server. The shape is the contract's `leerInterfaz`
// (packages/feature/src/sitios.ts); this piece only carries it: the page asks (`fijar`), the server validates, writes the file and tells every page.
// A page may send the server at most WS_FRAME_MAX (1024) bytes in one message, and a text field holds at most 512 bytes, so the layer's JSON
// travels cut into PARTES pieces of PARTE_BYTES bytes (`c0`, `c1`, in order; the JSON of a valid layer is plain ASCII, so a cut never splits a
// character). Together 1000 bytes: about 35 entries, enough to fix every frame, window and headset panel of a world.
// Nothing here touches the simulation or the fingerprint; a world nobody fixes behaves exactly as before.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";
import type { Fields } from "../../packages/feature/src/index.ts";

/** The state's only key. */
export const INTERFAZ = "interfaz";
/** The file inside the world's entorno/ folder. */
export const FICHERO = "interfaz.json";
export const PARTES = 2, PARTE_BYTES = 500;
/** The most a layer's JSON may take on the wire. */
export const MAX_BYTES = PARTES * PARTE_BYTES;
/** The names of the pieces, in order: c0, c1. */
export const NOMBRES_PARTES: readonly string[] = Array.from({ length: PARTES }, (_, i) => `c${i}`);

const partesCampos = (): Fields => Object.fromEntries(NOMBRES_PARTES.map((n) => [n, { kind: "text", maxBytes: PARTE_BYTES, default: "" } as const]));

/** Cut a text (ASCII) into the pieces the wire carries; null = it does not fit in MAX_BYTES. Pure. */
export function partir(texto: string): Record<string, string> | null {
  if (new TextEncoder().encode(texto).length > MAX_BYTES) return null;
  const out: Record<string, string> = {};
  NOMBRES_PARTES.forEach((n, i) => { out[n] = texto.slice(i * PARTE_BYTES, (i + 1) * PARTE_BYTES); });
  return out;
}
/** Put the pieces back together (what is missing counts as empty). Pure. */
export const unir = (m: Record<string, unknown> | undefined): string => NOMBRES_PARTES.map((n) => String(m?.[n] ?? "")).join("");

export const interfazMundo = defineFeature({
  id: "interfaz-mundo",
  entrada: { via: "menu", donde: "Settings (O) › Interface › Edit interface › Fix for this world" },
  encendido: "fija", encendidoMotivo: "it holds where the owner fixed the screens; with none set it does nothing",
  version: 1,
  level: "base",
  describe: "Los sitios de las pantallas del mundo: el dueño fija dónde va cada pantalla para todos. Se guardan en entorno/interfaz.json; los cambia quien manda en el mundo y llegan a todas las páginas al momento.",
  state: {
    describe: "Una entrada, «interfaz»: capa = el JSON de la capa del mundo (marcos, ocultos, paneles, vr; 'numinia-engine/interfaz-mundo@1' sin el campo schema) cortado en trozos c0 y c1 de 500 bytes que se leen en orden (como mucho 1000 bytes, unas 35 entradas; todo vacío = el mundo no fija nada), y guardado (false = el mundo no tiene carpeta donde escribir: el cambio dura hasta reiniciar).",
    fields: { ...partesCampos(), guardado: { kind: "bool", default: true } },
  },
  intents: {
    fijar: {
      describe: "Fijar los sitios de las pantallas para todo el mundo: la capa entera ({\"marcos\":{},\"ocultos\":[],\"paneles\":{},\"vr\":{}}, cortada en trozos c0 y c1 de 500 bytes, 1000 como mucho); lo que falta vuelve al sitio del motor, «{}» quita la capa del mundo. Solo quien manda en el mundo; el servidor la valida (si falla, dice la ruta), escribe entorno/interfaz.json y avisa a todas las páginas.",
      spoken: "fijar las pantallas del mundo",
      fields: explica(partesCampos(), { c0: "primer trozo del JSON de la capa de pantallas", c1: "segundo trozo del JSON; vacío si cabe en c0" }),
      rate: { perSecond: 1, burst: 3 },
    },
  },
  events: {
    permiso: { describe: "Si puedes fijar las pantallas del mundo (llega al entrar y al identificarte).", fields: { fijar: { kind: "bool" } }, announce: "silent" },
    cambiado: { describe: "Los sitios de las pantallas del mundo han cambiado.", fields: { entradas: { kind: "int", min: 0, max: 1000 } }, announce: { text: "Los sitios de las pantallas del mundo cambiaron ({entradas} fijados)", sound: "suave", importance: 0 } },
    rechazado: { describe: "Tu cambio de los sitios de las pantallas no se hizo, y por qué (con la ruta del fallo).", fields: { motivo: { kind: "text", maxBytes: 240 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
  },
});
