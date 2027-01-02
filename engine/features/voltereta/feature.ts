// voltereta — declaration (DSH1). The roll: a short forward tumble of about 3 m along the ground, the second way to cross a few metres fast (the
// dash is the first: features/impulso). It needs no change of the simulation: the SERVER pushes the body (`api.ordenar({ empujar })`, the push
// the simulation already has: it decays by itself, slides along walls and stops at them, never goes through one), so the page asks only WHICH
// WAY (a stick direction, never a position) and nothing a page says can put a body anywhere. The server refuses, with the reason, what cannot be
// done now (switch off, in the air, seated, recharging, no direction) and tells whoever is within 40 m (`rueda`) so their pages play the roll clip.
// One switch (the state entry «mundo», present = on; the Features window flips it: features/interruptor.ts), off by default in a world.
// Recipe: docs/extender/voltereta.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** The state entry that exists only while the piece is on. */
export const CLAVE = "mundo";
/** Metres the roll carries the body on flat ground (the push the server gives, run to its end: test/voltereta.test.ts measures it). */
export const VOLTERETA_M = 3;
/** Seconds before the same person may roll again. */
export const ENFRIAMIENTO_S = 1.5;
/** Who sees someone roll (m). */
export const VER_M = 40;
/** The clip the roll plays (activos/animaciones/voltereta.vrma, own work CC0: tools/vrma/hacer-a-mano.mjs) and how long the body is held in it (s: 27 frames at 30 fps). */
export const CLIP_VOLTERETA = "voltereta";
export const CLIP_VOLTERETA_S = 0.9;

const quien = { kind: "int", min: 0, max: 65535 } as const;
const eje = { kind: "int", min: -127, max: 127 } as const;

export const voltereta = defineFeature({
  id: "voltereta",
  entrada: { via: "interruptor", donde: "Features › Roll" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes voltereta.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Una voltereta: ruedas unos 3 m hacia donde vas, por el suelo (te paras ante una pared), y esperas 1,5 s para repetir. La decide el servidor con el empuje que la simulación ya tiene: la página solo dice hacia dónde. Pieza con interruptor (Funcionalidades), apagada por defecto.",
  store: { describe: "Si está encendida (`estado`) cuando no hay carpeta del mundo; con carpeta, voltereta.json. No va a las páginas.", personas: false },
  state: {
    describe: "Una entrada, «mundo», solo mientras está encendida.",
    fields: { activa: { kind: "bool", default: true } },
  },
  intents: {
    encender: { describe: "Encender o apagar la voltereta del mundo (activa). Solo quien dirige o manda. Se guarda en voltereta.json.", spoken: "encender o apagar la voltereta", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender la voltereta, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
    voltereta: { describe: "Dar una voltereta de unos 3 m hacia una dirección (dx, dz = el rumbo de la palanca en el mundo, -127..127; no hace falta que sea unitario). Por el suelo; te paras ante una pared. 1,5 s de espera; no en el aire ni sentado. Sin dirección no hay voltereta.", spoken: "dar una voltereta", fields: explica({ dx: eje, dz: eje }, { dx: "rumbo en el eje x del mundo, -127..127 (no hace falta unitario)", dz: "rumbo en el eje z del mundo, -127..127" }), rate: { perSecond: 4, burst: 4 } },
  },
  events: {
    rueda: { describe: "Alguien a 40 m (o tú) da una voltereta; quien = su entidad; dx, dz = el rumbo (-127..127). La página pone el clip de rodar.", fields: { quien, dx: eje, dz: eje }, announce: "silent" },
    rechazado: { describe: "A ti solo: no hubo voltereta, y por qué (apagada, aún se recarga, estás en el aire, sentado, sin dirección, ahora no puedes).", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo (quien dirige o manda).", fields: { encender: { kind: "bool" } }, announce: "silent" },
  },
});
