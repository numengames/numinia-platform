// trampolin — declaration (PZ1, «Plataforma de salto»). A pad on the ground: whoever steps on it is thrown up into the air to the
// height the builder set, no gesture needed (stepping IS the verb; an agent just walks onto it). The SERVER decides every launch
// (AGENTS.md rule 4) INSIDE the simulation step (sim 12, integers only): whoever stands on a pad's disc is thrown up. The owner's page runs
// that same step on the same pads (their state reaches it to be drawn), so the takeoff needs no round trip; a world with no pads keeps the
// exact fingerprint it had. The page draws the pad (a lazy chunk of packages/render) and the Features switch; the people nearby see the flight
// because the simulation moves the body. A world turns the piece on with `entorno/trampolines.json` (or the «Jump pads» switch). Recipe: docs/extender/trampolin.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** What a builder may set (metres). 25: `fixed` step 0.1 still packs into 8 bits (0..250), so the wire width of `altura` is unchanged. */
export const ALTURA_MIN_M = 1, ALTURA_MAX_M = 25, ALTURA_DEFECTO_M = 5;
/** A sideways boost (m/s, along the pad's direction `dx`,`dz`): 0 = none. The cap is the simulation's push cap (`IMPULSO_MAX`, a test checks they agree). With a boost a pad may have height 0 (a flat boost pad). */
export const EMPUJE_MAX_M_S = 20;
export const RADIO_MIN_M = 0.5, RADIO_MAX_M = 6, RADIO_DEFECTO_M = 1.2;
/** Most pads one world lists (each is a state entry with a card). */
export const PLATAFORMAS_MAX = 32;
/** The simulation's gravity (m/s², `GRAVITY` in packages/sim: a test checks they agree: features cannot import the sim). */
export const GRAVEDAD_M_S2 = 20;
/** Feet within this height of the pad's top (m) count as standing on it. */
export const TOLERANCIA_Y_M = 0.35;
/** Applied inputs (20 Hz) before the same person may be thrown again (`PAD_ENFRIA_TICKS` in packages/sim: a test checks they agree). */
export const ENFRIA_TICKS = 10;
/** The notice and the «someone flew» event are said at most this often per person (ticks): bouncing on a pad must not flood a screen reader. */
export const AVISA_TICKS = 60;
/** Who is told that someone launched (m). */
export const VER_M = 40;

const ID = { kind: "text", maxBytes: 16 } as const;
const COORD = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const ALTURA = { kind: "fixed", min: 0, max: ALTURA_MAX_M, step: 0.1, default: ALTURA_DEFECTO_M } as const;
const EMPUJE = { kind: "fixed", min: 0, max: EMPUJE_MAX_M_S, step: 0.1, default: 0 } as const;
const DIR = { kind: "fixed", min: -1, max: 1, step: 0.001, default: 0 } as const;

export const trampolin = defineFeature({
  id: "trampolin",
  afecta: "pads", // the simulation's pad table is made from this state
  entrada: { via: "interruptor", donde: "Features › Jump pads" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes trampolines.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Plataforma de salto o de impulso: pisarla te lanza por el aire a la altura que fija quien construye (1–25 m) y/o te empuja de lado (hasta 20 m/s, hacia una dirección), sin ningún gesto; los cercanos te ven volar. Lo decide el servidor (dentro del paso de la simulación: la página del que pisa lo predice, sin esperar a la red). Pieza con interruptor (Funcionalidades): apagada, no hay plataformas.",
  store: { describe: "Sin carpeta del mundo donde escribir trampolines.json: si están encendidas y sus plataformas (`estado`). Con carpeta lo guarda trampolines.json. Nada de esto va a las páginas.", personas: false },
  state: {
    describe: "Una plataforma por clave (su id): nombre, dónde está (x, z; y = altura de su superficie, m), su radio (m) y la altura a la que lanza (m); y, si la plataforma da un empuje de lado, su fuerza (empuje, m/s) y su dirección (dx, dz: vector unidad hacia donde empuja; 0,0 = sin empuje de lado).",
    fields: { nombre: { kind: "text", maxBytes: 60 }, x: COORD, y: { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 }, z: COORD,
      radio: { kind: "fixed", min: RADIO_MIN_M, max: RADIO_MAX_M, step: 0.1, default: RADIO_DEFECTO_M }, altura: ALTURA, empuje: EMPUJE, dx: DIR, dz: DIR,
      losa: { kind: "bool", default: true } }, // losa (additive, last): false = the page draws no generated slab (the world already has a model there)
    card: { role: "objeto", name: "{nombre}", description: "Plataforma de salto o impulso: pisarla te lanza ({altura} m arriba, {empuje} m/s de lado hacia {dx}, {dz}). Sin gesto.", en: { description: "Jump or boost pad: step on it to be launched ({altura} m up, {empuje} m/s sideways toward {dx}, {dz}). No gesture." }, at: ["x", "z"] },
    radius: 64,
  },
  intents: {
    encender: { describe: "Encender o apagar las plataformas de salto del mundo (activa = true/false). Solo quien dirige aquí (rol, /dueño o llevando el báculo) o quien manda. Encendido por primera vez sin plataformas: el servidor pone una junto a quien lo enciende y la guarda en trampolines.json. Apagarlo quita las plataformas (se guardan).", spoken: "encender las plataformas de salto", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender las plataformas de salto, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
  },
  events: {
    lanzado: { describe: "A ti solo: una plataforma te ha lanzado por el aire; altura en metros. Se dice como mucho cada 3 s.", fields: { altura: ALTURA }, announce: { text: "Jump pad: you are thrown {altura} m up.", sound: "magia", importance: 1 } },
    impulsado: { describe: "A ti solo: una plataforma de impulso te ha empujado de lado (empuje en m/s; altura en metros, 0 si no te subió). Se dice como mucho cada 3 s.", fields: { altura: ALTURA, empuje: EMPUJE }, announce: { text: "Boost pad: you are pushed sideways at {empuje} m/s.", sound: "magia", importance: 1 } },
    lanza: { describe: "A quien esté a 40 m: alguien (quien) ha salido lanzado por una plataforma (cosa = su id; altura en metros). Se ve el vuelo; no hay aviso.", fields: { quien: { kind: "int", min: 0, max: 65535 }, cosa: ID, altura: ALTURA, empuje: EMPUJE }, announce: "silent" },
    rechazado: { describe: "No se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo (quien dirige o manda). Con eso la página muestra o no su interruptor.", fields: { encender: { kind: "bool" } }, announce: "silent" },
    encendido: { describe: "A todos (al entrar y cuando cambia): si las plataformas están encendidas en este mundo; la página lo usa para el interruptor de Funcionalidades.", fields: { activa: { kind: "bool" } }, announce: "silent" },
  },
});
