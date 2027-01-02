// trepar — declaration (TRE1, sim 11). Climbing: a thing the world flags `trepable` (a block, a wall, a ledge: world data, never every wall)
// can be climbed: push the stick (or the keys, or the phone's finger, or the headset's stick) against its face and the body goes up it at
// 1.5 m/s, and over the top (the mantle) onto it, standing. A hold button (a key you assign, the «Climb» button on a phone, the `trepar` verb for an
// agent) climbs without pushing; the stick pushed away from the face comes down; a jump lets go. The SIMULATION decides (sim 11): the face,
// the speed, the ceiling and the mantle are part of the step, from the input alone, so the page's prediction lands where the server does
// and nothing a page says can put a body anywhere. This feature keeps ONE switch (is climbing on in this world: the state entry «mundo»,
// present = on; the Features window flips it, who may: features/interruptor.ts), lets an agent hold the climb without hands (`trepar`), and
// tells the near when someone starts to climb (`trepa`) and when they reach the top (`corona`). A world with the switch off publishes
// nothing, runs the exact same step as before and keeps its fingerprint. Recipe: docs/extender/trepar.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** The state entry that exists only while the piece is on (the simulation reads it as `trepar:mundo`: packages/sim CLAVE_TREPAR). */
export const CLAVE = "mundo";
/** Who sees someone climb (m). */
export const VER_M = 30;
/** Metres per second the body climbs (the simulation's TREPAR_V × 20; a test checks they agree: features cannot import the sim). */
export const VELOCIDAD_M_S = 1.5;
const quien = { kind: "int", min: 0, max: 65535 } as const;
const dm = { kind: "int", min: -30000, max: 30000 } as const; // decimetres: the world is ±2000 m wide

export const trepar = defineFeature({
  id: "trepar",
  afecta: "solidos", // the switch changes which faces the simulation lets a body climb
  entrada: { via: "interruptor", donde: "Features › Climbing" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes trepar.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Trepar caras que el mundo marca trepables: empuja contra ellas (o mantén el botón) y subes a 1,5 m/s; arriba pasas por encima. Saltar suelta. Lo decide la simulación. Pieza con interruptor (Funcionalidades), apagada por defecto.",
  store: { describe: "Si está encendida (`estado`) cuando no hay carpeta del mundo; con carpeta, trepar.json. No va a las páginas.", personas: false },
  state: {
    describe: "Una entrada, «mundo», solo mientras está encendida. Qué se trepa lo dice cada cosa (`trepable`).",
    fields: { activa: { kind: "bool", default: true } },
  },
  intents: {
    encender: { describe: "Encender o apagar el trepar del mundo (activa). Solo quien dirige o manda. Se guarda en trepar.json.", spoken: "encender o apagar el trepar", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender el trepar, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
    trepar: { describe: "Sujetar o soltar (on) el botón de trepar de tu cuerpo, sin manos en una página (una IA): pegado a una cara trepable, sube. Sin efecto lejos de una. Se suelta al desconectarte.", spoken: "trepar", fields: explica({ on: { kind: "bool" } }, { on: "true = sujetar el botón de trepar, false = soltar" }), rate: { perSecond: 4, burst: 8 } },
  },
  events: {
    trepa: { describe: "Alguien a 30 m (o tú) empieza a trepar; x, y, z en decímetros.", fields: { quien, x: dm, y: dm, z: dm }, announce: "silent" },
    corona: { describe: "A ti solo: has llegado arriba y estás de pie; x, y, z en decímetros.", fields: { quien, x: dm, y: dm, z: dm }, announce: { text: "You are on top.", sound: "suave", importance: 1 } },
    rechazado: { describe: "No se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo (quien dirige o manda).", fields: { encender: { kind: "bool" } }, announce: "silent" },
  },
});
