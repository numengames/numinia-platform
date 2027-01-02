// explosion — declaration (EFX4, v1). Something in the world blows up. R-1: a world turns it on without code — it wires it
// in `disparadores.json` (`{ "accion": "explota", "objeto": "Barril" }` or `{ "accion": "explota", "x": 4, "y": 0, "z": 2,
// "sitio": "aire", "tamano": 2 }`) and a button, a zone, a mission step or a trap makes it explode for everyone near; with no cable,
// nothing is drawn and nothing is sent. Another piece (a trap, a skill, the end of a race) asks the same way: the page API is
// `view.efectos.explosion` (docs/extender/efectos.md), and this piece is only the server's way of telling pages about one.
//
// **The server decides** where and how big (a thing's own place when the cable names a thing), and tells only those NEAR the
// blast (`near` + `radius`, never everyone): the area of interest. Each page draws it by itself and shakes its own view only if its
// person is close (the page knows where it stands). Nothing here touches the simulation or the fingerprint.
//
// Accessible path (principle 1): the event carries its sentence («Una explosión en Barril»), which the page says in its live region;
// there is no «boom» in the house catalogue (`features/sonido/catalogo.json`), so today the sound is the house notice «aviso».
import { defineFeature } from "../../packages/feature/src/index.ts";

/** Who is told about a blast (m): the picture can be seen from afar, the shake is felt closer (`SACUDIDA_CERCA_M` in packages/render). */
export const CERCA_M = 40;
export const SITIOS = ["suelo", "aire"] as const;
export const TAMANO_MIN = 0.5, TAMANO_MAX = 3;

const X = { kind: "fixed", min: -2000, max: 2000, step: 0.01, default: 0 } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 } as const;

export const explosion = defineFeature({
  id: "explosion",
  entrada: { via: "construir", donde: "Build › Wiring › it makes it explode at" },
  encendido: "fija", encendidoMotivo: "it happens only when the cable asks",
  version: 1,
  level: "base",
  describe: "Explosiones del mundo: fogonazo, bola de fuego, humo negro y se va en 1,5 s. Las pide el cable (`explota` en disparadores.json) o cualquier pieza; el servidor decide dónde y cuánta, y avisa solo a quien está cerca.",
  events: {
    explota: {
      describe: "Algo explota en un punto del mundo (metros): en el suelo (anillo de onda y trozos que saltan) o en el aire (un anillo), de tamaño 0,5–3 (1 = un barril). Solo a quien está a menos de 40 m; la página la dibuja y, si su persona está cerca, sacude la vista.",
      fields: { x: X, y: Y, z: X, sitio: { kind: "enum", values: SITIOS, default: "suelo" }, tamano: { kind: "fixed", min: TAMANO_MIN, max: TAMANO_MAX, step: 0.1, default: 1 }, texto: { kind: "text", maxBytes: 120 } },
      announce: { text: "{texto}", sound: "aviso", importance: 1, at: ["x", "z"] },
    },
  },
});
