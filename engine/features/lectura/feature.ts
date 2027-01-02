// lectura — declaration (v1). A paged reading piece (a book, a lectern, a notice board): «E» beside it opens a reader with a title,
// «page 2 of 4» and previous/next; reaching the LAST page counts as read (no minimum time per page, so a screen reader or a slow reader
// is never blocked); progress is kept per person and survives a restart; pages cannot be skipped (the server only lets you reach
// the page after the furthest one you have reached). Reading all of it sends a server-only event `leido { quien, id, evento }` that
// the cable (a `senal` trigger) hears, so a world can open a door, give a quest step or a reward. Text only in v1.
// A world turns the piece on with `entorno/lecturas.json`; without the file nothing exists (off, zero cost). It has a switch (Features window).
// Recipe: docs/extender/lectura.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** Limits (estimated: a page that fits a phone screen without scrolling much; see limits.json «lectura»). */
export const LECTURAS_MAX = 24, PAGINAS_MAX = 12, PAGINA_CARACTERES_MAX = 1200, PAGINA_BYTES_MAX = 1800, TITULO_BYTES_MAX = 80;
/** How near you must be to start and to go on reading (m) when the file gives no `radio`. */
export const RADIO_DEFECTO_M = 2.5, RADIO_MAX_M = 16;

const ID = { kind: "text", maxBytes: 16 } as const;
const X = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 } as const;
const TITULO = { kind: "text", maxBytes: TITULO_BYTES_MAX, default: "" } as const;
/** A text field holds at most 512 bytes on the wire, so a page travels in up to four pieces per language (`es1`..`es4`, `en1`..`en4`; the client joins them). */
export const TROZO_BYTES = 500;
const TROZO = { kind: "text", maxBytes: 512, default: "" } as const;
const PAGINA = { kind: "int", min: 1, max: PAGINAS_MAX } as const;

export const lectura = defineFeature({
  id: "lectura",
  entrada: { via: "interruptor", donde: "Features › Readings" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes lecturas.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Lectura por páginas (un libro, un atril, un tablón): «E» junto a ella abre un lector con título, «página 2 de 4», anterior y siguiente. Llegar a la última página cuenta como leído (sin tiempo mínimo por página). El progreso es de cada persona y sobrevive al reinicio; no se saltan páginas (el servidor solo deja ir a la siguiente a la más lejana que alcanzaste). Al leerla entera el servidor avisa al cable con una señal. Solo texto. Es una pieza con interruptor (Funcionalidades): sin lecturas.json está apagada y cuesta 0.",
  store: { describe: "Por persona y lectura, la página más lejana alcanzada (`m:<id>:<quienId>`) y si ya la leyó entera (`l:<id>:<quienId>`); sin carpeta del mundo donde escribir lecturas.json, también si están encendidas y sus lecturas (`estado`). El texto de las páginas no va aquí ni al estado: llega solo a quien lee. De quien no tiene identidad no se guarda nada: dura lo que dura su visita.", personas: ["m:*:<id>", "l:*:<id>"] },
  state: {
    describe: "Una entrada por lectura (clave = su id): nombre (es), nombreEn (en; vacío = el mismo), dónde está (x, y, z), desde cuánto se usa (radio, m) y cuántas páginas tiene (paginas). El texto de las páginas nunca va aquí.",
    fields: { nombre: { kind: "text", maxBytes: TITULO_BYTES_MAX }, nombreEn: TITULO, x: X, y: Y, z: X, radio: { kind: "fixed", min: 0.5, max: RADIO_MAX_M, step: 0.1, default: RADIO_DEFECTO_M }, paginas: PAGINA },
    card: { role: "objeto", name: "{nombre}", description: "Una lectura de {paginas} páginas: «E» y se abre; leerla hasta el final cuenta como leída", at: ["x", "z"], actions: ["leer"], interact: { intent: "leer", prompt: "leer {nombre}", radius: "radio", key: "id" } },
    radius: 64,
  },
  intents: {
    leer: { describe: "Abrir una lectura (id = cuál): hay que estar cerca. Te lleva a la página donde ibas (la primera si es nueva o ya la leíste entera).", spoken: "leer", fields: explica({ id: ID }, { id: "id de la lectura (su clave en el estado)" }), rate: { perSecond: 2, burst: 4 } },
    pagina: { describe: "Ir a una página de la lectura abierta (n = su número, desde 1). Solo se puede ir a una ya alcanzada o a la siguiente a la más lejana: no se saltan páginas. Llegar a la última cuenta como leído.", spoken: "pasar de página", fields: explica({ id: ID, n: PAGINA }, { id: "id de la lectura abierta (su clave en el estado)", n: "número de página, desde 1" }), rate: { perSecond: 4, burst: 8 } },
    cerrar: { describe: "Cerrar la lectura que tienes abierta (el progreso se queda).", spoken: "cerrar la lectura", fields: explica({ id: ID }, { id: "id de la lectura abierta (su clave en el estado)" }), rate: { perSecond: 2, burst: 4 } },
    encender: { describe: "Encender o apagar las lecturas del mundo (activa = true/false). Solo quien dirige aquí (rol, /dueño o llevando el báculo) o quien manda. Apagarlas cierra los lectores abiertos y quita las lecturas (el fichero y el progreso se guardan).", spoken: "encender o apagar las lecturas", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender las lecturas, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
  },
  events: {
    pagina: {
      describe: "A ti solo: la página que lees ahora (texto en castellano `es1..es4` y en inglés `en1..en4`, en trozos de hasta 512 bytes que la página une; el inglés vacío = el castellano). n de de; maxima = la más lejana alcanzada; leida = ya la leíste entera. El texto no va nunca en la ficha ni a otras personas.",
      fields: { id: ID, n: PAGINA, de: PAGINA, maxima: PAGINA, leida: { kind: "bool", default: false }, titulo: TITULO, tituloEn: TITULO, subtitulo: TITULO, subtituloEn: TITULO, es1: TROZO, es2: TROZO, es3: TROZO, es4: TROZO, en1: TROZO, en2: TROZO, en3: TROZO, en4: TROZO, anuncio: { kind: "text", maxBytes: 140 } },
      announce: { text: "{anuncio}", sound: "suave", importance: 1 },
    },
    fin: { describe: "A ti solo: llegaste a la última página: la lectura cuenta como leída (una sola vez por persona).", fields: { id: ID, anuncio: { kind: "text", maxBytes: 140 } }, announce: { text: "{anuncio}", sound: "exito", importance: 1 } },
    leido: { describe: "Solo para el servidor: una persona acaba de leer una lectura entera (una sola vez). quien = su entidad, id = la lectura, evento = el nombre de la señal que oye el cable (vacío = ninguna).", fields: { quien: { kind: "int", min: 0, max: 65535 }, id: ID, evento: { kind: "text", maxBytes: 32, default: "" } }, announce: "silent" },
    cerrado: { describe: "A ti solo: tu lectura se cerró (la pediste, te alejaste o se apagó la pieza).", fields: { id: ID }, announce: "silent" },
    rechazado: { describe: "No se hizo, y por qué (lejos, saltar páginas, no hay tal lectura…).", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo (quien dirige o manda). Con eso la página muestra o no su interruptor.", fields: { encender: { kind: "bool" } }, announce: "silent" },
  },
});
