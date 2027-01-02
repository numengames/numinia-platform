// aspecto — declaration (PZ3, «Cambiar de skin»). Change your look in the middle of play: use a wardrobe (a thing of the world: «E»
// opens the list, an agent names the look), step into a dressing zone (the look lasts while you stand in it) or let whoever directs
// give one to a person (or to everybody) for a while. Everyone sees the avatar with the new look. The SERVER decides every look:
// only the avatars the world lists (`entorno/aspectos.json`: a house avatar or one of the world's own, so the licence checks of
// features/avatar still apply), never a page's word, never an AI (its body is fixed by the world). The look is dressed through
// features/avatar's shared state (this feature only tells it `viste` / `desviste`, server-only), so every page draws it with the
// code that already draws a chosen avatar. The swap is a short blink (the same light as a trip, EFX3). A world turns the piece on
// with `entorno/aspectos.json` or the Features switch; off, nobody changes and nothing runs. Recipe: docs/extender/aspecto.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** What a world may list. */
export const ASPECTOS_MAX = 16, ARMARIOS_MAX = 32, ZONAS_MAX = 32;
/** The longest a temporary look may last (seconds); 0 = until it is taken off or the person leaves. */
export const SEGUNDOS_MAX = 3600;
/** How far a wardrobe is used from (m) by default, the radius of a zone, and the least/most of any radius (m). */
export const USO_M = 2.5, RADIO_ZONA_M = 3, RADIO_MAX_M = 12, RADIO_MIN_M = 0.5;
/** The word that means «my own avatar»: asking for it takes any look off. */
export const PROPIO = "propio";
/** The id of a look: a house avatar (activos/avatares/catalogo.json) or one of the world's own (entorno/avatares.json). */
export const ID_ASPECTO = /^[a-z0-9][a-z0-9-]{0,31}$/;
/** Ticks (20 Hz) between the light that takes the old look away and the new look: the swap happens in the middle of the blink. */
export const CAMBIO_TICKS = 8;
/** Who sees the blink (m). */
export const VER_M = 40;
/** The notice «now you are …» is said at most this often per person (ticks): stepping in and out of a zone must not flood a screen reader. */
export const AVISA_TICKS = 40;

const ID = { kind: "text", maxBytes: 16 } as const;
const COORD = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const ASPECTO = { kind: "text", maxBytes: 32 } as const;
const NOMBRE = { kind: "text", maxBytes: 60 } as const;
const SEGUNDOS = { kind: "int", min: 0, max: SEGUNDOS_MAX, default: 0 } as const;

export const aspecto = defineFeature({
  id: "aspecto",
  entrada: { via: "interruptor", donde: "Features › Change look" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes aspectos.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Cambiar de aspecto: armario, zona de disfraz u orden de quien dirige. Decide el servidor, solo entre los avatares que lista el mundo (aspectos.json).",
  store: { describe: "Sin carpeta de mundo: si está encendida y su lista. Con carpeta, aspectos.json.", personas: false },
  state: {
    describe: "Armario o zona de disfraz: nombre, sitio, radio, alcance (m) y ficha (resumen).",
    fields: { tipo: { kind: "enum", values: ["armario", "zona"], default: "armario" }, nombre: NOMBRE, x: COORD, y: { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 }, z: COORD,
      radio: { kind: "fixed", min: RADIO_MIN_M, max: RADIO_MAX_M, step: 0.1, default: 1.2 }, uso: { kind: "fixed", min: 0, max: 16, step: 0.1, default: USO_M },
      resumen: { kind: "text", maxBytes: 240 }, summary: { kind: "text", maxBytes: 240 } },
    card: { role: "objeto", name: "{nombre}", description: "{resumen}", en: { description: "{summary}" }, at: ["x", "z"], actions: ["usar", "cambiar"], interact: { intent: "usar", prompt: "cambiar de aspecto", radius: "uso", key: "cosa" } },
    radius: 64,
  },
  intents: {
    usar: { describe: "Abrir un armario (cosa = su id): dice sus aspectos. A 2,5 m.", spoken: "abrir el armario", fields: explica({ cosa: ID }, { cosa: "id del armario (su clave en el estado)" }), rate: { perSecond: 2, burst: 4 } },
    cambiar: { describe: "Cambiar de aspecto en un armario (cosa, aspecto; «propio» = tu avatar). A 2,5 m.", spoken: "cambiar de aspecto", fields: explica({ cosa: ID, aspecto: ASPECTO }, { cosa: "id del armario (su clave en el estado)", aspecto: "id del aspecto; «propio» = tu avatar" }), rate: { perSecond: 2, burst: 4 } },
    volver: { describe: "Volver a tu propio avatar, donde estés.", spoken: "volver a mi aspecto", fields: {}, rate: { perSecond: 1, burst: 4 } },
    dar: { describe: "Dar un aspecto a una persona o a «todos», unos segundos (0 = hasta quitarlo). Solo quien dirige o manda.", spoken: "dar un aspecto", fields: explica({ a: { kind: "text", maxBytes: 40 }, aspecto: ASPECTO, segundos: SEGUNDOS }, { a: "nombre de la persona, o «todos»", aspecto: "id del aspecto que das", segundos: "duración en segundos; 0 = hasta quitarlo" }), rate: { perSecond: 1, burst: 4 } },
    encender: { describe: "Encender o apagar el cambio de aspecto. Solo quien dirige o manda.", spoken: "encender o apagar el cambio de aspecto", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender el cambio de aspecto, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
  },
  events: {
    menu: { describe: "A ti solo: armario abierto: nombre y aspectos (opciones «id=nombre|…»).", fields: { cosa: ID, nombre: NOMBRE, opciones: { kind: "text", maxBytes: 512 }, lectura: { kind: "text", maxBytes: 512 } }, announce: { text: "{nombre}: elige tu aspecto — {lectura}", sound: "suave", importance: 1 } },
    cambia: { describe: "A ti solo: tu aspecto cambió.", fields: { aspecto: ASPECTO, nombre: NOMBRE, temporal: { kind: "bool", default: false } }, announce: { text: "Ahora eres {nombre}", sound: "magia", importance: 1 } },
    vuelve: { describe: "A ti solo: vuelves a tu avatar.", fields: {}, announce: { text: "Vuelves a tu aspecto", sound: "suave", importance: 1 } },
    destello: { describe: "A 40 m: alguien cambia de aspecto. Sin aviso.", fields: { quien: { kind: "int", min: 0, max: 65535 }, tipo: { kind: "enum", values: ["sale", "llega"], default: "sale" }, x: COORD, y: { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 }, z: COORD }, announce: "silent" },
    viste: { describe: "Solo servidor: quien viste este aspecto.", fields: { quien: { kind: "int", min: 0, max: 65535 }, tipo: { kind: "enum", values: ["casa", "subido"], default: "casa" }, modelo: { kind: "int", min: 0, max: 999, default: 0 }, sha: { kind: "text", maxBytes: 64, default: "" }, ext: { kind: "text", maxBytes: 4, default: "" } }, announce: "silent" },
    desviste: { describe: "Solo servidor: quien vuelve a su avatar.", fields: { quien: { kind: "int", min: 0, max: 65535 } }, announce: "silent" },
    rechazado: { describe: "No se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender piezas.", fields: { encender: { kind: "bool" } }, announce: "silent" },
    encendido: { describe: "A todos: si está encendido.", fields: { activa: { kind: "bool" } }, announce: "silent" },
  },
});
