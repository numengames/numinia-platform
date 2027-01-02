// capsulas — declaration (CAP1, «Cápsulas»). Each person carries a small box of capsules; a capsule holds a whole activity (a fishing
// pond, a darts board). They throw one and it unfolds where it lands, for whoever is near; they pick it up and it is a capsule again.
// The SERVER decides every throw (AGENTS.md rule 4): it picks the spot a few metres ahead of the person's authoritative position, refuses
// (with a reason) water, steep or outside ground, somebody standing there, another activity or object too close, a second unfolded
// capsule of the same person and a throw too soon after the last one, and unfolds the kit through the piece that owns it (fishing, darts:
// features/colocar.ts hooks). The kit is a TEMPORARY site of that piece: never saved, folded on pickup and when its owner leaves. The page
// only throws, draws the arc and the puff and keeps a small panel (a lazy chunk, apps/plaza/capsulas.ts). A world turns the piece on with
// `entorno/capsulas.json` (or the «Capsules» switch); off, it costs nothing. Recipe: docs/extender/capsulas.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

import { TIPOS } from "./tipos.ts";
export { TIPOS }; // the kinds live in tipos.ts (the page's first load names them without this whole declaration)
/** How far ahead of the person a capsule lands (m). */
export const DISTANCIA_LANZAR_M = 5;
/** Ticks (20 Hz) a person waits between two throws. */
export const ENFRIA_TICKS = 40;
/** Most capsules unfolded at once in one world (each is a site with a card). */
export const CAPSULAS_MAX = 32;
/** The least distance (m) between where a capsule lands and a builder's object (centre to centre). */
export const OBJETO_MIN_M = 1.5;
/** The margin (m) around water where a capsule does not land. */
export const AGUA_MARGEN_M = 1.5;
/** The most capsules one person may have out at once (a world's `capsulas.json` `porPersona` picks 1…this; the default is 1). */
export const POR_PERSONA_MAX = 3;
/** Who is told that someone threw or folded a capsule (m). */
export const VER_M = 40;

const ID = { kind: "text", maxBytes: 16 } as const;
const COORD = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const ALTURA = { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 } as const;
const TIPO = { kind: "enum", values: TIPOS } as const;
const TEXTO = { kind: "text", maxBytes: 120 } as const;

export const capsulas = defineFeature({
  id: "capsulas",
  entrada: { via: "interruptor", donde: "Features › Capsules" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes capsulas.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Cápsulas: cada persona lleva una cajita de cápsulas; cada cápsula guarda una actividad entera (un estanque de pesca, una diana). Lanzas una y se despliega donde cae; la recoges y vuelve a ser cápsula. Una desplegada por persona; las decide el servidor. Pieza con interruptor (Funcionalidades): apagada, no hay cápsulas.",
  store: { describe: "Sin carpeta del mundo donde escribir capsulas.json: si las cápsulas están encendidas (`estado`). Con carpeta lo guarda capsulas.json. Las cápsulas desplegadas no se guardan nunca: un reinicio las pliega.", personas: false },
  state: {
    describe: "Una cápsula desplegada por clave (su id, «cap-…»): de quién es, de qué clase, y dónde cayó (x, z; y = el suelo ahí, m). La actividad desplegada (el estanque, la diana) es además un sitio temporal de su propia pieza.",
    fields: { dueno: { kind: "text", maxBytes: 40 }, tipo: TIPO, x: COORD, y: ALTURA, z: COORD },
    card: {
      role: "objeto",
      name: "Cápsula de {dueno}",
      description: "Cápsula desplegada ({tipo}) de {dueno}. La recoge quien la lanzó (o quien dirige) con «recoger»; se pliega sola si se va.",
      en: { description: "Unfolded capsule ({tipo}) of {dueno}. Its owner (or whoever directs) picks it up with «recoger»; it folds if they leave." },
      at: ["x", "z"],
      actions: ["recoger"],
    },
    radius: 64,
  },
  intents: {
    lanzar: {
      describe: "Lanzar una cápsula de la caja (tipo = estanque | diana). El servidor elige dónde cae: 5 m delante de ti, en el suelo (`mira` = hacia dónde miras en grados: 0 mira a +z, 90 a +x). Lo rechaza, con el motivo, si ahí hay agua, el suelo está inclinado o fuera del mundo, hay alguien encima, otra actividad u objeto demasiado cerca, ya tienes una cápsula desplegada, lanzaste hace menos de 2 s o el mundo ya tiene demasiadas. Solo si las cápsulas están encendidas y la pieza de esa clase (pesca, dardos) está en el mundo.",
      spoken: "lanzar una cápsula",
      fields: explica({ tipo: TIPO, mira: { kind: "fixed", min: -180, max: 180, step: 0.1, default: 0 } }, { tipo: "actividad de la cápsula: estanque o diana", mira: "hacia dónde mira, en grados: 0 = +z, 90 = +x" }),
      rate: { perSecond: 1, burst: 3 },
    },
    recoger: {
      describe: "Recoger tu cápsula desplegada: la actividad se pliega y vuelve a la caja. Con `id` (su clave, «cap-…»): solo quien dirige aquí o manda puede plegar la de otra persona. Si alguien está usando la actividad, espera a que termine.",
      spoken: "recoger una cápsula",
      fields: explica({ id: ID }, { id: "id de la cápsula (tuya; ajena si diriges o mandas); vacío = la última que lanzaste" }),
      rate: { perSecond: 2, burst: 4 },
    },
    caja: { describe: "Preguntar qué dice el mundo de las cápsulas: el servidor contesta con `encendido` (si están encendidas), `permiso` (si puedes cambiarlo) y, si lo están, `caja` (las clases de cápsula que ofrece este mundo y cuál tienes fuera). La página lo pide al abrirse por si cargó tarde; una IA, al entrar.", spoken: "ver mi caja de cápsulas", fields: {}, rate: { perSecond: 1, burst: 3 } },
    recogerTodas: { describe: "Recoge todas tus cápsulas de golpe (solo las tuyas); la que alguien esté usando se queda.", spoken: "recoger todas mis cápsulas", fields: {}, rate: { perSecond: 1, burst: 3 } },
    encender: { describe: "Encender o apagar las cápsulas del mundo (activa = true/false). Solo quien dirige aquí (rol, /dueño o llevando el báculo) o quien manda. Apagarlas pliega las desplegadas.", spoken: "encender las cápsulas", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender las cápsulas, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
  },
  events: {
    caja: { describe: "A ti solo (al entrar y cada vez que cambia tu caja): qué clases de cápsula ofrece este mundo ahora (`tipos`, separadas por comas) y cuál tienes fuera (`fuera`: su clase, o vacío; `afuera`: todas, «id:clase» con comas; `max`: cuántas puedes tener).", fields: { tipos: { kind: "text", maxBytes: 40 }, fuera: ID, id: ID, afuera: { kind: "text", maxBytes: 80, default: "" }, max: { kind: "int", min: 1, max: 8, default: 1 } }, announce: "silent" },
    desplegada: { describe: "A ti solo: tu cápsula cayó y se desplegó (`id`, su clase y dónde cayó, desde dónde la lanzaste).", fields: { id: ID, tipo: TIPO, ox: COORD, oz: COORD, x: COORD, y: ALTURA, z: COORD, texto: TEXTO }, announce: { text: "{texto}", sound: "magia", importance: 1, at: ["x", "z"] } },
    lanza: { describe: "A quien esté a 40 m: alguien (quien, `nombre`) lanzó una cápsula y se desplegó; se ve el arco y la nube blanca.", fields: { quien: { kind: "int", min: 0, max: 65535 }, nombre: { kind: "text", maxBytes: 40 }, id: ID, tipo: TIPO, ox: COORD, oz: COORD, x: COORD, y: ALTURA, z: COORD, texto: TEXTO }, announce: { text: "{texto}", sound: "suave", importance: 1, at: ["x", "z"] } },
    plegada: { describe: "A ti solo: tu cápsula se plegó y está otra vez en la caja (`motivo` = recoger | salida | apagada | director).", fields: { id: ID, tipo: TIPO, x: COORD, y: ALTURA, z: COORD, motivo: { kind: "text", maxBytes: 16 }, texto: TEXTO }, announce: { text: "{texto}", sound: "suave", importance: 1 } },
    pliega: { describe: "A quien esté a 40 m: la cápsula de alguien (`nombre`) se plegó; se ve cómo se encoge.", fields: { id: ID, tipo: TIPO, x: COORD, y: ALTURA, z: COORD, nombre: { kind: "text", maxBytes: 40 }, texto: TEXTO }, announce: { text: "{texto}", sound: "suave", importance: 0, at: ["x", "z"] } },
    rechazado: { describe: "No se hizo, y por qué (y cómo arreglarlo). `interruptor` = era la orden de encender o apagar (la página lo muestra junto al interruptor).", fields: { motivo: { kind: "text", maxBytes: 160 }, interruptor: { kind: "bool", default: false } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo (quien dirige o manda). Con eso la página muestra o no su interruptor.", fields: { encender: { kind: "bool" } }, announce: "silent" },
    encendido: { describe: "A todos (al entrar y cuando cambia): si las cápsulas están encendidas en este mundo; la página lo usa para el interruptor de Funcionalidades y para cargar el panel.", fields: { activa: { kind: "bool" } }, announce: "silent" },
  },
});
