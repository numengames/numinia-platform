// impulso — declaration (v2, movement feel). The dash is a short teleport along the ground: the person is moved 6 m in the direction they
// are heading (or facing) in one step, stopping before a wall or the end of the ground, and cannot dash again for 2 s. The SIMULATION
// decides (sim 10: the end point and the cooldown are part of the step, so the page's prediction lands where the server does); the page
// only says WHICH WAY (a stick direction, never a position). This feature turns the intent (agents, other clients) into a recorded order of
// the simulation, tells whoever is near where the dash went (the page draws a trail) and refuses, with the reason, what cannot be done.
// Recipe: docs/extender/impulso.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** Metres the dash covers (the simulation's IMPULSO_DIST; a test checks they agree: features cannot import the sim). */
export const IMPULSO_M = 6;
/** Seconds before the same person may dash again (the simulation's IMPULSO_ENFRIA_TICKS / 20). */
export const ENFRIAMIENTO_S = 2;
/** Who sees someone dash (m). */
export const VER_M = 40;
/** Ms an OTHER person's trail and glide wait after the event (they are drawn 150 ms in the past). Twin of the render package's `RETRASO_AJENO_MS` (features cannot import it; a test checks they agree). */
export const RETRASO_AJENO_MS = 100;

const quien = { kind: "int", min: 0, max: 65535 } as const;
const eje = { kind: "int", min: -127, max: 127 } as const;
const dm = { kind: "int", min: -30000, max: 30000 } as const; // decimetres: the world is ±2000 m wide

export const impulso = defineFeature({
  id: "impulso",
  entrada: { via: "menu", donde: "Action bar › Dash (T)" },
  encendido: "fija", encendidoMotivo: "the simulation dashes on a player's own input; a piece cannot stop it",
  version: 2,
  level: "base",
  describe: "Un impulso corto: te desplazas 6 m de golpe hacia donde vas (o hacia donde miras), por el suelo, y te paras antes de una pared o del borde; luego 2 s de espera. Lo decide el servidor: la página solo dice hacia dónde.",
  intents: {
    impulso: {
      describe: "Desplazarte 6 m hacia una dirección (dx, dz = el rumbo de la palanca en el mundo, -127..127; no hace falta que sea unitario). Al instante, por el suelo; te paras antes de una pared o del borde. 2 s de espera; no en el aire. Sin dirección no hay impulso.",
      spoken: "dar un impulso",
      fields: explica({ dx: eje, dz: eje }, { dx: "rumbo en el eje x del mundo, -127..127 (no hace falta unitario)", dz: "rumbo en el eje z del mundo, -127..127" }),
      rate: { perSecond: 4, burst: 4 },
    },
  },
  events: {
    impulsa: { describe: "Alguien a 40 m (o tú) ha dado un impulso; quien = su entidad; x0, y0, z0 = de dónde salió y x1, y1, z1 = dónde quedó, en decímetros (la página dibuja la estela entre los dos).", fields: { quien, x0: dm, y0: dm, z0: dm, x1: dm, y1: dm, z1: dm }, announce: "silent" },
    rechazado: { describe: "A ti solo: no hubo impulso, y por qué (aún se recarga, estás en el aire, sin dirección, sin sitio delante, ahora no puedes).", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
  },
});
