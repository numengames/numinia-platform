// cogibles — declaration (v1, J4). A thing you pick up and put down: `coger {cosa}` from close by («E: coger Caja» on a
// PC, the button on a phone, the ray and trigger in VR) and the SERVER hands it to you: every page then draws it in your
// hand (view.lleva) instead of on the floor; `soltar` (Q, the button, or /soltar) leaves it where you stand; leaving the
// world drops it too. Tap to take; one thing in hand per person (two hands when the world says `manos: 2`). A world brings them in MUNDO_DIR/interacciones.json (`cosas`).
// Not a quest item (those are cosa@1 of features/misiones) nor a good you own (features/bienes): just a thing of the
// world anyone may carry. Recipe: docs/extender/puertas-botones-y-cosas-que-se-cogen.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

export const ALCANCE_M = 64;
export const CERCA_M = 30;
/** Things one person carries at a time in a world that does not turn the two hands on (the old rule). */
export const EN_MANOS_MAX = 1;
/** COG1: hands a person has when the world turns them on (interacciones.json `manos: 2`): two one-hand things, or one two-hand thing. */
export const MANOS_MAX = 2;
/** Nobody carries it. */
export const NADIE = -1;
/** COG1: «coger» is instant on a press (no hold): the server alone guards against a doubled press (a repeat within this many ticks of a take is ignored, no error). */
export const REPETIDO_TICKS = 10;

/** TIR1: a throw. Speed (m/s) at charge 0 and at charge 100; gravity; how long a flight may last (s); how high (m) above the feet the
 * thing leaves the hand; how far in front of the thrower (m) it starts; the steepest aim up and down (the vertical share of a unit direction). */
export const LANZAR_V_MIN = 4;
export const LANZAR_V_MAX = 14;
export const LANZAR_GRAVEDAD = 9.8;
export const LANZAR_VUELO_MAX_S = 8;
export const LANZAR_MANO_M = 1.3;
export const LANZAR_ADELANTE_M = 0.6;
export const LANZAR_ARRIBA_MAX = 0.85;
export const LANZAR_ABAJO_MAX = -0.5;

const ID = { kind: "text", maxBytes: 16 } as const;
const DIR = { kind: "fixed", min: -1, max: 1, step: 0.001, default: 0 } as const;
const X = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 } as const;
const QUIEN = { kind: "int", min: 0, max: 65535 } as const;

export const cogibles = defineFeature({
  id: "cogibles",
  entrada: { via: "interruptor", donde: "Features › Things to pick up" },
  encendido: "funciones",
  version: 1,
  level: "base",
  describe: "Cosas del mundo que se cogen y se sueltan: «E: coger» al lado (igual en el ordenador, el móvil y el visor); el servidor te la da y todos la ven en tu mano; «Soltar» (Q, el botón o /soltar) la deja donde estás, y al salir del mundo se suelta sola. Con las dos manos encendidas en el mundo, dos cosas de una mano o una de dos; si no cabe otra, se suelta la más antigua. Sin ellas, una cosa por persona. Se coge al pulsar, sin mantener.",
  state: {
    describe: "Una cosa por clave: nombre, dónde está en el suelo (x, z; y = altura, m), su modelo (sha256 de un .glb del servidor; vacío = la caja de la casa), su tamaño (escala), desde cuánto se coge (radio, m; 0 mientras alguien la lleva), quién la lleva (portador: la entidad, -1 = nadie), con cuántas manos se coge (manos: 1 o 2) y en cuál va (mano: 0 derecha, 1 izquierda).",
    fields: {
      nombre: { kind: "text", maxBytes: 60 }, x: X, y: Y, z: X,
      modelo: { kind: "text", maxBytes: 64 },
      escala: { kind: "fixed", min: 0.05, max: 4, step: 0.01, default: 0.4 },
      radio: { kind: "fixed", min: 0, max: 16, step: 0.1, default: 2 },
      portador: { kind: "int", min: NADIE, max: 65535, default: NADIE },
      manos: { kind: "int", min: 1, max: 2, default: 1 },
      mano: { kind: "int", min: 0, max: 1, default: 0 },
    },
    card: { role: "objeto", name: "{nombre}", description: "Cosa que se coge con {manos} mano(s); mano {mano}: 0 derecha, 1 izquierda. El servidor decide", at: ["x", "z"], actions: ["coger", "soltar", "lanzar"], interact: { intent: "coger", prompt: "coger {nombre}", radius: "radio", key: "cosa" } },
    radius: ALCANCE_M,
  },
  intents: {
    coger: { describe: "Coger la cosa. Hay que estar a su alcance y nadie debe llevarla; si tus manos están llenas, el servidor suelta la más antigua (o rechaza, si el mundo solo tiene una mano).", spoken: "coger la cosa", fields: explica({ cosa: ID }, { cosa: "id de la cosa (su clave en el estado)" }), rate: { perSecond: 2, burst: 4 } },
    soltar: { describe: "Soltar lo que llevas donde estás (cosa vacía = lo último que cogiste).", spoken: "soltar la cosa", fields: explica({ cosa: ID }, { cosa: "id de la cosa; vacío = la última que cogiste (su clave en el estado)" }), rate: { perSecond: 2, burst: 4 } },
    lanzar: {
      describe: "Lanzar lo que llevas: fuerza 0-100 (cuánto cargaste; cosa vacía = lo de la mano derecha) y la dirección a la que apuntas (dx, dy, dz; se normaliza). El servidor limita la velocidad y la inclinación, simula el vuelo y la cosa se queda donde cae.",
      spoken: "lanzar la cosa",
      fields: explica({ cosa: ID, fuerza: { kind: "int", min: 0, max: 100, default: 50 }, dx: DIR, dy: DIR, dz: DIR }, { cosa: "id de la cosa; vacío = la de la mano derecha (su clave en el estado)", fuerza: "cuánto cargaste el tiro, 0..100", dx: "dirección del tiro, componente x (se normaliza)", dy: "dirección, componente y (arriba)", dz: "dirección, componente z" }),
      rate: { perSecond: 2, burst: 4 },
    },
  },
  events: {
    cambio: {
      describe: "Una cosa cambia de manos: quién, cuál, su nombre, si la cogió, la soltó o la lanzó, y la frase. A quien esté cerca (CERCA_M).",
      fields: { quien: QUIEN, cosa: ID, nombre: { kind: "text", maxBytes: 60 }, que: { kind: "enum", values: ["cogida", "soltada", "lanzada"] }, texto: { kind: "text", maxBytes: 120 } },
      announce: { text: "{texto}", sound: "suave", importance: 1, who: "quien" },
    },
    rechazado: { describe: "No se hizo, y por qué (lejos, la lleva otro, ya llevas una).", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    aterriza: {
      describe: "Una cosa lanzada cae al suelo y se queda: cuál, su nombre, a cuántos metros de donde se lanzó y la frase. A quien esté cerca de donde cae (CERCA_M).",
      fields: { cosa: ID, nombre: { kind: "text", maxBytes: 60 }, metros: { kind: "int", min: 0, max: 255 }, texto: { kind: "text", maxBytes: 120 } },
      announce: { text: "{texto}", sound: "suave", importance: 1 },
    },
  },
});
