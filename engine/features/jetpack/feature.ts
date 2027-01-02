// jetpack — declaration (v2). A jetpack is an OBJECT of the world: walk up, press «E» and it goes into your BACKPACK (features/inventario:
// a relic of class «jetpack», one per person; the pack in the world stays for the next person). You put it on, and take it off, from the
// backpack (the inventory's «Carry» / «Put away»), or with the buttons and /quitar. While it is on you fly with no limit — no fuel, no recharge —
// five times the walking pace (and in a flying pose: the body tilted forward, arms back, legs together), with the flight that already exists
// (features/vuelo: Space climbs, Ctrl or C descends); taking it off in the air does NOT drop you: you stay lifted and glide down (the page
// holds «descend») and it comes off when you touch the ground; leaving takes it off at once and the inventory keeps it carried for your return. The SERVER decides everything: who may put it on (a free pack within 2 m,
// nobody else wearing it, you wear none, not reading the norms), the flight permission (`api.concederVuelo`, a grant per avatar,
// whatever the world's `vuelo` says) and the landing. A page only asks. A pack is a thing of the world (state entry WITH `at`, a card
// and `interact`: «E: ponerte la mochila» beside it). A world turns the piece on with `entorno/jetpacks.json`; without the file
// nothing changes. It is a piece with a switch (Features window). Later (not here): fly with both hands in VR, fuel.
// Recipe: docs/extender/jetpack.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** How near you must be to put it on (m), and how many packs a world may have. */
export const COGER_M = 2;
/** The relic the inventory keeps (class), its name, and how long a landing may take before the pack comes off anyway (s: a visitor with no page to descend). */
export const CLASE = "jetpack", NOMBRE = "Mochila jetpack", ATERRIZAR_MAX_S = 20;
export const SITIOS_MAX = 16;
/** Nobody wears it. */
export const LIBRE = -1;
/** What the page draws on the back (render/puestos.ts knows this shape: boxes and cylinders, no asset). */
export const FORMA = "forma:jetpack";

const ID = { kind: "text", maxBytes: 16 } as const;
const X = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 } as const;
const QUIEN = { kind: "int", min: 0, max: 65535 } as const;

export const jetpack = defineFeature({
  id: "jetpack",
  entrada: { via: "interruptor", donde: "Features › Jetpacks" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes jetpacks.json; not on the list of functions yet",
  version: 3, // v3: the intent `equipar` (put on the pack that is in your backpack, from a bar slot or an agent) and the server-only event `llevar` for the inventory; v2: the pack goes to the inventory (`coger` replaces `ponerse`), worn entries `w<entity>` (hidden cards) with `vuela`/`baja`, events `otorga`/`guardada` for the inventory;
  level: "base",
  describe: "Mochila de jetpack: un objeto del mundo. «E» junto a ella y pasa a tu mochila (Inventario; la del mundo se queda para los demás, una por persona). Desde el Inventario te la pones («Llevar») y te la quitas («Guardar»): puesta, se ve en tu espalda (para todos) y vuelas sin límite, sin combustible, cinco veces más rápido que andando y con postura de vuelo (cuerpo inclinado, brazos atrás, piernas juntas); Espacio sube, Ctrl o C baja; botón «Volar» o /volar para despegar, /aterrizar para bajar. Quitártela en el aire (Inventario, botón, /quitar) NO te deja caer: sigues volando, bajas despacio y se guarda al tocar el suelo. Una mochila, una persona. El servidor decide quién la lleva y quién vuela. Es una pieza con interruptor (Funcionalidades): apagada, no hay mochilas.",
  store: { describe: "Sin carpeta del mundo donde escribir jetpacks.json: si están encendidos y sus sitios (`estado`), para que sobrevivan al reinicio. Con carpeta lo guarda jetpacks.json. Nada de esto va a las páginas.", personas: false },
  state: {
    describe: "Dos clases de entrada. Una mochila del mundo por clave (su id): su nombre (etiqueta), dónde está (x, z; y = altura, m) y desde cuánto se coge (radio, m). Y por cada persona que la lleva puesta `w<entidad>` (sin ficha: `oculto`): portador = su entidad, quien = su nombre, vuela = está volando, baja = se la quita y está bajando.",
    fields: {
      nombre: { kind: "text", maxBytes: 60 }, x: X, y: Y, z: X,
      radio: { kind: "fixed", min: 0, max: 16, step: 0.1, default: COGER_M },
      vuela: { kind: "bool", default: false }, baja: { kind: "bool", default: false }, oculto: { kind: "bool", default: false },
      portador: { kind: "int", min: LIBRE, max: 65535, default: LIBRE },
      quien: { kind: "text", maxBytes: 40 },
    },
    card: { role: "objeto", name: "{nombre}", description: "Una mochila de jetpack: «E» y pasa a tu mochila; desde el Inventario te la pones y vuelas sin límite. El servidor decide quién la lleva", at: ["x", "z"], actions: ["coger", "quitarse", "despegar"], hiddenWhen: "oculto", interact: { intent: "coger", prompt: "coger {nombre}", radius: "radio", key: "cosa" } },
    radius: 64,
  },
  intents: {
    coger: { describe: "Coger la mochila del mundo (cosa = cuál): pasa a tu Inventario como reliquia (una por persona). Hay que estar a 2 m y haber aceptado las normas. Para volar, llévala desde el Inventario (equipar).", spoken: "coger la mochila", fields: explica({ cosa: ID }, { cosa: "id de la mochila (su clave en el estado)" }), rate: { perSecond: 2, burst: 4 } },
    equipar: { describe: "Ponerte la mochila de jetpack que llevas en el Inventario (no se pone sola al cogerla). El servidor decide y dice por qué si no.", spoken: "ponerme la mochila", fields: {}, rate: { perSecond: 1, burst: 4 } },
    quitarse: { describe: "Quitarte la mochila (y guardarla en el Inventario). En el suelo, al momento; en el aire sigues volando y bajas despacio, y se quita al tocar el suelo.", spoken: "quitarme la mochila", fields: {}, rate: { perSecond: 1, burst: 4 } },
    despegar: { describe: "Empezar o dejar de volar con la mochila puesta (activa = true/false). Sin mochila, el servidor lo rechaza.", spoken: "volar con la mochila", fields: explica({ activa: { kind: "bool" } }, { activa: "true = volar, false = dejar de volar" }), rate: { perSecond: 2, burst: 6 } },
    encender: { describe: "Encender o apagar las mochilas del mundo (activa = true/false). Solo quien dirige aquí (rol, /dueño o llevando el báculo) o quien manda. Encendido por primera vez sin sitios: el servidor pone una mochila junto a quien lo enciende y guarda el sitio en jetpacks.json. Apagarlo aterriza y quita la mochila a quien la lleve (los sitios se guardan).", spoken: "encender o apagar las mochilas", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender las mochilas, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
  },
  events: {
    cambio: { describe: "Alguien se pone o se quita una mochila: quién (quien), cuál (cosa), su nombre, qué pasó y la frase. A quien esté cerca.", fields: { quien: QUIEN, cosa: ID, nombre: { kind: "text", maxBytes: 60 }, que: { kind: "enum", values: ["puesta", "quitada", "cogida", "bajando"] }, texto: { kind: "text", maxBytes: 120 } }, announce: { text: "{texto}", sound: "suave", importance: 1, who: "quien" } },
    otorga: { describe: "Solo en el servidor: la mochila cogida pasa al Inventario de quien la cogió (reliquia de clase «jetpack»; `unico`: si ya la tiene, el Inventario la rechaza). Lo oye la función inventario; ninguna página lo recibe.", fields: { quien: QUIEN, tipo: { kind: "enum", values: ["reliquia"] }, clase: { kind: "text", maxBytes: 32 }, nombre: { kind: "text", maxBytes: 40 }, unico: { kind: "bool" } }, announce: "silent" },
    llevar: { describe: "Solo servidor: pide al Inventario llevar la mochila de la persona (clase «jetpack»).", fields: { quien: QUIEN, clase: { kind: "text", maxBytes: 32 }, nombre: { kind: "text", maxBytes: 40 } }, announce: "silent" },
    guardada: { describe: "Solo en el servidor: a alguien se le ha quitado la mochila (botón, /quitar, apagar la pieza): el Inventario la marca como no llevada.", fields: { quien: QUIEN, clase: { kind: "text", maxBytes: 32 } }, announce: "silent" },
    rechazado: { describe: "No se hizo, y por qué (lejos, ya la tienes, no la llevas, sin mochila no se vuela…).", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo (mochilas, asientos, dados…): quien dirige o manda. Con eso la página muestra o no su interruptor.", fields: { encender: { kind: "bool" } }, announce: "silent" },
  },
});
