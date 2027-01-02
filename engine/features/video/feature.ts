// video — declaration. A SCREEN is a thing of the world into which a world's designer loads one video from a provider registry
// (proveedores/: local, youtube, twitch, enlace). A world turns the piece on with `entorno/videos.json` (`activa: true`; no file
// or `activa: false` = off: no screen, no cost) or with the Features switch. The SERVER owns the screens and the addresses: the
// page asks `abrir {id}` (E, a click, a button, an agent) and the server, after checking the distance, answers the one address
// to use. Nothing autoplays; one video at a time; it is closed on walking away; tier C/D show the poster only.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";
import { PROVEEDOR_IDS } from "./proveedores/index.ts";

/** Most screens one world lists. */
export const PANTALLAS_MAX = 32;
/** Who gets the screens in their state, from afar (m). */
export const ALCANCE_ESTADO_M = 64;
export const ALCANCE_M = { min: 1, max: 30, defecto: 6 } as const;
export const ANCHO_M = { min: 0.5, max: 16, defecto: 3.2 } as const;
export const ALTO_M = { min: 0.3, max: 9, defecto: 1.8 } as const;
export const REF_MAX = 300, TITULO_MAX = 60, TEXTO_MAX = 120;

const ID = { kind: "text", maxBytes: 16 } as const;
const POS = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: 0.01, default: 1.6 } as const;
const URL_F = { kind: "text", maxBytes: REF_MAX } as const;

export const video = defineFeature({
  id: "video",
  entrada: { via: "interruptor", donde: "Features › Video screens" },
  encendido: "fichero", encendidoMotivo: "its own `encender` verb writes videos.json; not on the list of functions yet",
  version: 1,
  level: "base",
  describe: "Pantallas de vídeo: una pantalla vacía del mundo a la que quien diseña le carga un vídeo de un proveedor (local = un fichero del propio mundo que se ve también en VR; youtube y twitch = su reproductor en un panel, solo tras pulsar; enlace = se abre fuera). Nada arranca solo, solo suena uno a la vez y se cierra al alejarte. Las direcciones las da siempre el servidor.",
  state: {
    describe: "Una entrada por pantalla (clave = su id). titulo = lo que lee el lector de pantalla; proveedor y ref = qué vídeo (local: sha256.mp4|webm del mundo; youtube: id; twitch: canal; enlace: https); poster = imagen del mundo (sha256.png|jpg|webp) o vacío; x, y (centro), z en metros y ry en grados (hacia dónde mira); ancho × alto en metros; alcance = desde cuántos metros se abre.",
    fields: { titulo: { kind: "text", maxBytes: TITULO_MAX }, proveedor: { kind: "enum", values: PROVEEDOR_IDS }, ref: URL_F, poster: { kind: "text", maxBytes: 80, default: "" }, x: POS, y: Y, z: POS, ry: { kind: "fixed", min: -180, max: 180, step: 0.1, default: 0 }, ancho: { kind: "fixed", min: ANCHO_M.min, max: ANCHO_M.max, step: 0.01, default: ANCHO_M.defecto }, alto: { kind: "fixed", min: ALTO_M.min, max: ALTO_M.max, step: 0.01, default: ALTO_M.defecto }, alcance: { kind: "fixed", min: ALCANCE_M.min, max: ALCANCE_M.max, step: 0.5, default: ALCANCE_M.defecto } },
    card: { role: "pantalla", name: "{titulo}", description: "Pantalla de vídeo ({proveedor}): se abre desde cerca; no arranca sola", at: ["x", "z"], actions: ["abrir"], interact: { intent: "abrir", prompt: "ver {titulo}", radius: "alcance", key: "id" } },
    radius: ALCANCE_ESTADO_M,
  },
  intents: {
    abrir: { describe: "Abrir una pantalla de vídeo (id) estando cerca: el servidor comprueba la distancia y te contesta, solo a ti, con la dirección que has de usar (el evento «abierto»). No reproduce nada por sí solo.", spoken: "ver un vídeo", fields: explica({ id: ID }, { id: "id de la pantalla de vídeo (su clave en el estado)" }), rate: { perSecond: 1, burst: 3 } },
    poner: { describe: "Cambiar el vídeo de una pantalla (id) pegando su enlace: YouTube, un canal de Twitch, un vídeo subido a este mundo (/a/<sha256>.mp4|webm) o una página https de un sitio de la lista del mundo. Solo quien dirige, quien manda o quien puede construir, y estando cerca. Se guarda en videos.json y lo ven todos.", spoken: "poner un vídeo en la pantalla", fields: explica({ id: ID, enlace: URL_F }, { id: "id de la pantalla de vídeo (su clave en el estado)", enlace: "la dirección del vídeo, tal como se copia del navegador" }), rate: { perSecond: 1, burst: 3 } },
    encender: { describe: "Encender o apagar las pantallas de vídeo del mundo (activa = true/false). Solo quien dirige aquí (rol, /dueño o llevando el báculo) o quien manda. Apagadas, la lista de videos.json se guarda y no hay pantallas.", spoken: "encender o apagar las pantallas de vídeo", fields: explica({ activa: { kind: "bool" } }, { activa: "true = encender las pantallas de vídeo, false = apagar" }), rate: { perSecond: 1, burst: 6 } },
  },
  events: {
    abierto: { describe: "A ti solo: la pantalla que abriste y la dirección que has de usar. modo = textura (un fichero del mundo, se ve en el propio mundo), panel (el reproductor de otro sitio, solo tras pulsar «Reproducir») o fuera (solo un enlace). padre = a la dirección hay que añadirle el nombre de esta página.", fields: { id: ID, proveedor: { kind: "enum", values: PROVEEDOR_IDS }, modo: { kind: "enum", values: ["textura", "panel", "fuera"] }, url: URL_F, pagina: URL_F, padre: { kind: "bool" }, titulo: { kind: "text", maxBytes: TITULO_MAX }, texto: { kind: "text", maxBytes: TEXTO_MAX } }, announce: { text: "{texto}", sound: "suave", importance: 1 } },
    rechazado: { describe: "Lo que pediste con las pantallas de vídeo no se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 200 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    permiso: { describe: "A ti solo: si puedes encender y apagar piezas del mundo (quien dirige o manda), y si puedes cambiar el vídeo de una pantalla (además, quien construye).", fields: { encender: { kind: "bool" }, poner: { kind: "bool", default: false } }, announce: "silent" },
    senal: { describe: "Solo para el servidor. Una persona abrió una pantalla que tiene `senal` en videos.json: quien (la entidad), pantalla (id), evento (el nombre de la señal). El cable (disparadores) la oye y dispara los disparadores `tipo: senal` de ese nombre.", fields: { quien: { kind: "int", min: 0, max: 65535 }, pantalla: ID, evento: { kind: "text", maxBytes: 32 } }, announce: "silent" },
    encendido: { describe: "A todos (al entrar y cuando cambia): si las pantallas de vídeo están encendidas en este mundo.", fields: { activa: { kind: "bool" } }, announce: "silent" },
  },
});
