// voz-ia — declaration (VOZ1). Hearing the AI inhabitant: when an AI that is a player of the world says something near you, your
// page SPEAKS that line with the browser's own speech synthesis (its caption is the speech bubble over its head and the chat line
// that were always there). The piece is a SWITCH of the world (Features window) and off by default: a world without
// `entorno/voz-ia.json` (or with `activa: false`) has no state entry, nothing is spoken, and a page that does not have the
// switch on does no work at all. The server only keeps and publishes the switch (who may flip it: features/interruptor.ts); WHAT is
// spoken is decided on the page from facts the server already published (the line came in the near chat of a player the `ia`
// feature lists as an AI; people's lines are never spoken by this piece). Recipe: docs/extender/voz-ia.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** The state entry that exists only while the piece is on. */
export const CLAVE = "voz";
/** A near line is only spoken within this distance (m): the reach of the near chat. */
export const ALCANCE_M = 20;
/** Within this distance the line is spoken at the full volume; from here to ALCANCE_M it fades down to SUELO_VOLUMEN. */
export const PLENO_M = 4;
export const SUELO_VOLUMEN = 0.3;
/** Longest line spoken (characters). */
export const TEXTO_VOZ_MAX = 240;

export const vozIa = defineFeature({
  id: "voz-ia",
  entrada: { via: "interruptor", donde: "Features › AI voice" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes voz-ia.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Oír a la IA que habita el mundo: cuando una IA (jugadora del mundo) dice algo cerca de ti, tu página lo lee en voz alta con la voz del navegador (a menos de 20 m, más bajo cuanto más lejos), además del bocadillo sobre su cabeza y la línea del chat. Solo se dicen las frases de las IA, nunca las de las personas. Si el aparato no tiene voz, se queda el subtítulo y se avisa. Es una pieza con interruptor (Funcionalidades), apagada por defecto: apagada no cuesta nada.",
  store: { describe: "Sin carpeta del mundo donde escribir voz-ia.json: si está encendida (`estado`), para que sobreviva al reinicio. Con carpeta lo guarda voz-ia.json. Nada de esto va a las páginas.", personas: false },
  state: {
    describe: "Una sola entrada, «voz», que existe solo mientras la pieza está encendida (activa = true). Sin entrada = apagada.",
    fields: { activa: { kind: "bool", default: true } },
  },
  intents: {
    encender: { describe: "Encender o apagar la voz de las IA del mundo (activa = true/false). Solo quien dirige aquí (rol, /dueño o llevando el báculo) o quien manda. Se guarda en voz-ia.json.", spoken: "encender o apagar la voz de las IA", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender la voz de las IA, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
  },
  events: {
    rechazado: { describe: "No se hizo, y por qué (no puedes encender o apagar la voz de las IA, ya está así…).", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo (asientos, dados, voz de las IA…): quien dirige o manda. Con eso la página muestra o no su interruptor.", fields: { encender: { kind: "bool" } }, announce: "silent" },
  },
});
