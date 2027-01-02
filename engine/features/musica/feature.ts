// musica — declaration (PZ2, «Reproductor de música»). A speaker in the world plays a music file of the world (an .ogg or .mp3 kept in the
// world's own uploads, `datos/activos/<sha256>.ogg|mp3`): whoever is within its radius hears the track on the music bus, so the person's
// own «Music» slider governs it, and sees its name; a speaker marked `ambiente` plays for the whole world. The SERVER decides what plays
// (AGENTS.md rule 4): it keeps, per speaker, whether it plays and the world-clock tick at which the track's second 0 was (or the moment
// it was paused at), so a late joiner starts at the right second; the page only streams the file (`<audio>` into the audio graph, no big
// buffer) and obeys. Who may start or pause it for the whole world: whoever directs or rules (the same permission as the Features switch).
// Each listener may also mute it for themselves (this page only). A world turns the piece on with `entorno/altavoces.json` (or the
// «Music» switch). Recipe: docs/extender/musica.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** What a builder may set. Radius in metres: a speaker's state reaches the players within STATE_RADIUS (64 m), so 60 is the largest that is heard everywhere it is offered. */
export const RADIO_MIN_M = 2, RADIO_MAX_M = 60, RADIO_DEFECTO_M = 20;
export const VOLUMEN_DEFECTO = 0.8;
/** Most speakers one world lists (each is a state entry with a card). */
export const ALTAVOCES_MAX = 16;
/** A track is a file of the world's uploads: `<sha256>.ogg` or `<sha256>.mp3` (the upload door takes at most this many MB per file: `TOPES_MB` of packages/net, a test checks they agree). */
export const PISTA_RE = /^[0-9a-f]{64}\.(ogg|mp3)$/;
export const PISTA_MAX_MB = 8;
/** The server's tick rate (Hz) and the longest span the state keeps (ms): 2·10⁹ ms is 23 days of one uninterrupted play; the page wraps the position at the track's length. */
import { TICK_HZ, MS_MAX, TICK_MAX } from "../reloj-pista.ts";
export { TICK_HZ, MS_MAX, TICK_MAX };

const ID = { kind: "text", maxBytes: 16 } as const;
const COORD = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;

export const musica = defineFeature({
  id: "musica",
  entrada: { via: "interruptor", donde: "Features › Music" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes altavoces.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Reproductor de música: un altavoz del mundo toca una pista .ogg o .mp3 del mundo; se oye en el canal «Música», más fuerte cuanto más cerca (o en todo el mundo si es de ambiente). El servidor decide qué suena y desde qué segundo; quien dirige o manda lo pone y lo para; cada persona puede silenciarlo para sí. Interruptor en Funcionalidades; sin altavoces.json no cuesta nada.",
  store: { describe: "Si la música está encendida, cuando no hay carpeta del mundo (con carpeta, altavoces.json).", personas: false },
  state: {
    describe: "Un altavoz por clave: nombre, sitio (x, y, z), radio (m), pista (fichero del mundo, título, crédito), si suena, desde qué tic (`desde`) o en qué ms se paró (`quieto`), ambiente, bucle y volumen (0–1).",
    fields: {
      nombre: { kind: "text", maxBytes: 60 }, x: COORD, y: { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 }, z: COORD,
      radio: { kind: "fixed", min: RADIO_MIN_M, max: RADIO_MAX_M, step: 0.5, default: RADIO_DEFECTO_M },
      pista: { kind: "text", maxBytes: 80 }, titulo: { kind: "text", maxBytes: 80 }, credito: { kind: "text", maxBytes: 120 },
      estado: { kind: "text", maxBytes: 130 }, estadoEn: { kind: "text", maxBytes: 130 },
      sonando: { kind: "bool", default: false }, desde: { kind: "int", min: 0, max: TICK_MAX, default: 0 }, quieto: { kind: "int", min: 0, max: MS_MAX, default: 0 },
      ambiente: { kind: "bool", default: false }, bucle: { kind: "bool", default: true }, volumen: { kind: "fixed", min: 0, max: 1, step: 0.01, default: VOLUMEN_DEFECTO },
    },
    card: { role: "objeto", name: "{nombre}", description: "Altavoz · {estado}", en: { description: "Speaker · {estadoEn}" }, at: ["x", "z"] },
    radius: 64,
  },
  intents: {
    poner: { describe: "Poner la música (o seguir donde se paró) en un altavoz (`id`) o, sin id, en todos. Solo quien dirige o manda.", spoken: "poner música", fields: explica({ id: { ...ID, default: "" } }, { id: "id del altavoz; vacío = todos (su clave en el estado)" }), rate: { perSecond: 1, burst: 6 } },
    parar: { describe: "Parar la música (en pausa donde iba) en un altavoz (`id`) o, sin id, en todos. Solo quien dirige o manda.", spoken: "parar música", fields: explica({ id: { ...ID, default: "" } }, { id: "id del altavoz; vacío = todos (su clave en el estado)" }), rate: { perSecond: 1, burst: 6 } },
    encender: { describe: "Encender o apagar la música del mundo (`activa`). Solo quien dirige o manda. Apagada, quita los altavoces (quedan guardados).", spoken: "encender la música del mundo", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender la música, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
  },
  events: {
    suena: { describe: "Al alcance del altavoz (a todos si es de ambiente): una pista suena (`cosa` = altavoz).", fields: { cosa: ID, titulo: { kind: "text", maxBytes: 80 }, credito: { kind: "text", maxBytes: 120 } }, announce: { text: "Now playing: {titulo}", sound: "suave", importance: 1 } },
    pausa: { describe: "Al alcance del altavoz (a todos si es de ambiente): la pista se ha parado.", fields: { cosa: ID, titulo: { kind: "text", maxBytes: 80 } }, announce: { text: "Music paused: {titulo}", sound: "suave", importance: 1 } },
    aviso: { describe: "A ti solo: música encendida pero sin altavoces; dice cómo añadirlos.", fields: { texto: { kind: "text", maxBytes: 200 } }, announce: { text: "{texto}", sound: "aviso", importance: 1 } },
    rechazado: { describe: "No se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar la música y ponerla o pararla para todos (quien dirige o manda).", fields: { encender: { kind: "bool" } }, announce: "silent" },
    encendido: { describe: "A todos: si la música está encendida en este mundo (interruptor de Funcionalidades).", fields: { activa: { kind: "bool" } }, announce: "silent" },
  },
});