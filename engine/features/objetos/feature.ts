// objetos — declaration (H1: reusable models and the entities placed from them). Things placed in the world that stay:
// a model (by its sha256), where it is, how it is turned and scaled, its name. Built live by whoever may build
// (api.puede: the world's roles, H3; whether @todos builds is stored in the world — /construir todos|nadie).
// The zone's list reaches everyone who enters (no `at`: scenery is seen from afar); changes go to the whole zone.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";
import type { Fields } from "../../packages/feature/src/index.ts";
import { textoObjetos } from "./textos.ts";
import { MS_MAX, TICK_MAX } from "../reloj-pista.ts";

export const PASO = { pos: 0.01, grados: 0.1, escala: 0.01 } as const;
/** Most things one zone holds (the whole list reaches whoever enters: measured in test/objetos.test.ts). */
export const OBJETOS_MAX = 2000;
/** The solid things the simulation honours (packages/sim SOLIDS_MAX; features cannot import sim, test/solidos-tope.test.ts keeps the two equal): a builder who
 * makes one more solid is told it will not stop anyone (`aviso`), the thing still lands. */
export const SOLIDOS_TOPE = 512;
/** J18b story 6 — what the SERVER lets a brush put in a world (objetos `colocar`/`duplicar`, features/objetos/server.ts; limits.json `strokes_per_builder` and
 * `stroke_world_triangles_server`): live strokes per person; stroke triangles in the whole world (points × 16: 8 sides, 2 triangles a segment, flat caps);
 * `puntosMax` is a file's most points (packages/net/src/ficheros.ts TRAZO.puntosMax; features cannot import net, a test keeps the two equal), what an unreadable file counts as. */
export const TRAZOS = { porConstructor: 40, triangulosPorPunto: 16, triangulosMundo: 300_000, puntosMax: 600 } as const;
/** Changes each builder can undo. */
export const DESHACER_MAX = 50;
/** IA4: an inhabitant AI builds on a person's request (intent `encargo`): how long one lasts (ticks, 20 Hz; the AI renews it), the farthest the person may stand from the AI (m) and the most things a day the world's file may allow per person. */
export const ENCARGO_TICKS = 200;
export const ENCARGO_DISTANCIA_M = 60;
export const ENCARGO_TOPE_MAX = 1000;
export const OPS_VISTAS = 16; // how many recent operation numbers of one AI the world remembers, to answer a resend without redoing it

const X = { kind: "fixed", min: -2000, max: 2000, step: PASO.pos } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: PASO.pos, default: 0 } as const;
const GIRO = { kind: "fixed", min: -180, max: 180, step: PASO.grados, default: 0 } as const;
const ESCALA = { kind: "fixed", min: 0.05, max: 50, step: PASO.escala, default: 1 } as const;
const ID = { kind: "text", maxBytes: 16 } as const;
export const OBJETO_NOMBRE_MAX = 60;
const NOMBRE = { kind: "text", maxBytes: OBJETO_NOMBRE_MAX, default: "" } as const;
/** M22c: a tag the page puts on every message of ONE group action (move several, delete several together); the
 * server folds every message with the same tag (within the same instant) into a single undo step. "" = no group. */
const LOTE = { kind: "text", maxBytes: 16, default: "" } as const;
/** M22: what a transform may hold (the schema's own numbers), for builders that clamp before asking. */
export const LIMITES = { x: [X.min, X.max], y: [Y.min, Y.max], z: [X.min, X.max], giro: [GIRO.min, GIRO.max], escala: [ESCALA.min, ESCALA.max] } as const;

/** Where a thing is and how it is turned (degrees: yaw ry, then pitch rx, then roll rz) and scaled. */
const DONDE = { x: X, y: Y, z: X, rx: GIRO, ry: GIRO, rz: GIRO, sx: ESCALA, sy: ESCALA, sz: ESCALA } satisfies Fields;

/** U10: what a thing is. modelo = a .glb; imagen = a picture on a plane (png, jpg, webp); video = a screen that plays a
 * looped video (mp4, webm); sonido = a sphere of sound (mp3, ogg): inside it you hear the file, its radius is the scale;
 * J18b: trazo = a brush stroke painted in VR (a .trazo file, trazo@1 in packages/net/src/ficheros.ts; the renderer draws it in a later story). */
export const TIPOS = ["modelo", "imagen", "video", "sonido", "trazo"] as const;
export type Tipo = (typeof TIPOS)[number];
/** Which file extensions each kind takes (the server checks /a/<sha256>.<ext> exists). */
export const EXTENSIONES: Record<Tipo, readonly string[]> = { modelo: ["glb"], imagen: ["png", "jpg", "webp"], video: ["mp4", "webm"], sonido: ["mp3", "ogg"], trazo: ["trazo"] };
const TIPO = { kind: "enum", values: TIPOS, default: "modelo" } as const;
const EXT = { kind: "text", maxBytes: 5, default: "glb" } as const; // 5: «trazo» (J18b)
const VOLUMEN = { kind: "fixed", min: 0, max: 1, step: 0.01, default: 1 } as const;
/** U11: who hears a sound or a video: only inside its bubble, the whole zone, or everyone in the world. */
export const ALCANCES = ["burbuja", "zona", "todos"] as const;
const ALCANCE = { kind: "enum", values: ALCANCES, default: "burbuja" } as const;
/** H5: which mixer group a sound or a video belongs to (the sliders of Ajustes → Sonido): «musica» lowers with the music
 * volume, «efectos» with the effects one, «ambiente» is the bed of a place. «auto» = the engine's default (a long loop is
 * ambient, a short sound is an effect, a video is music). */
export const GRUPOS = ["auto", "musica", "efectos", "ambiente"] as const;
export type Grupo = (typeof GRUPOS)[number];
const GRUPO = { kind: "enum", values: GRUPOS, default: "auto" } as const;
/** U11: a video's bubble of sound, in metres (a sphere of sound uses its scale as its radius). */
const RADIO = { kind: "fixed", min: 0.5, max: 200, step: 0.1, default: 8 } as const;
/** U10: a box in metres (the solid's world box in the state; the model's own box, unscaled, in `ajustar`). */
const CAJA_V = { kind: "fixed", min: -2000, max: 2000, step: PASO.pos, default: 0 } as const;
const CAJA = { bx0: CAJA_V, by0: CAJA_V, bz0: CAJA_V, bx1: CAJA_V, by1: CAJA_V, bz1: CAJA_V } satisfies Fields;

/** M6: how a thing collides with people. ninguna = walked through; caja = its world box (what `solido: true` meant up
 * to version 5, and still means: `solido` stays as the box flag the simulation reads); malla = the model's own
 * triangles (M6 h3-h7 build the mesh collider; until then a `malla` thing also keeps its box, so it never collides
 * worse than `caja`). `colisionDe` reads a saved v5 thing (no `colision` yet) as `caja` when it was solid. */
export const COLISIONES = ["ninguna", "caja", "malla"] as const;
export type Colision = (typeof COLISIONES)[number];
const COLISION = { kind: "enum", values: COLISIONES, default: "ninguna" } as const;
export function colisionDe(o: { colision?: unknown; solido?: unknown } | Record<string, unknown> | undefined | null): Colision {
  const c = String(o?.colision ?? "");
  if (c === "caja" || c === "malla") return c;
  return o?.solido === true ? "caja" : "ninguna";
}

/** A thing that turns by itself (data only, no verb): the axis it spins around, in its own axes after its placed turn («ninguno» = it does not
 * spin), and the turns a minute (negative = the other way). The page turns it frame by frame, on top of where the state puts it: nothing is
 * sent, the simulation never sees it, and it stands still with «reduce motion», far away or behind you (packages/render/src/giro.ts). */
export const GIRA_EJES = ["ninguno", "x", "y", "z"] as const;
/** Most turns a minute (packages/render/src/giro.ts GIRO_VPM_MAX; features cannot import render, a test keeps the two equal). */
export const GIRA_VPM_MAX = 120;
const GIRA_EJE = { kind: "enum", values: GIRA_EJES, default: "ninguno" } as const;
const GIRA_VPM = { kind: "fixed", min: -GIRA_VPM_MAX, max: GIRA_VPM_MAX, step: 0.1, default: 0 } as const;

/** TEX1: the fabric a thing is dressed in (`tela`; «ninguna» = the model's own material). The keys are those of telas.json, the
 * catalogue the page fetches only when a thing wears one (test/telas.test.ts keeps the two equal: this list must stay small and
 * literal, because it is in the first load and the catalogue is not). */
export const TELAS = ["ninguna", "algodon", "lino", "lana", "vaquero", "cuero", "terciopelo", "lona", "pana"] as const;
export type Tela = (typeof TELAS)[number];
const TELA = { kind: "enum", values: TELAS, default: "ninguna" } as const;

/** A sound's own area. `auto` = the sphere of always (its radius is the scale, it falls with distance and stops at the edge): what every
 * sound saved before this has. The other shapes are upright and stand on the thing (the sphere is centred on it); outside them, silence. */
export const AREA_FORMAS = ["auto", "esfera", "cupula", "cilindro"] as const;
export type AreaForma = (typeof AREA_FORMAS)[number];
/** espacial = it comes from where the source is and falls with distance; uniforme = the same everywhere inside, from nowhere. */
export const ESCUCHAS = ["espacial", "uniforme"] as const;
export type Escucha = (typeof ESCUCHAS)[number];
const AREA = {
  areaForma: { kind: "enum", values: AREA_FORMAS, default: "auto" }, areaAltura: { kind: "fixed", min: 0.5, max: 50, step: 0.1, default: 3 },
  areaEscucha: { kind: "enum", values: ESCUCHAS, default: "espacial" }, areaInicio: { kind: "fixed", min: 0, max: 1, step: 0.01, default: 0.5 },
  areaBorde: { kind: "fixed", min: 0, max: 50, step: 0.1, default: 1 },
} as const satisfies Fields;
/** What the sliders of an editor may offer (the schema's own numbers). The radius is the scale of the sound. */
export const LIMITES_AREA = { radio: [ESCALA.min, ESCALA.max], altura: [AREA.areaAltura.min, AREA.areaAltura.max], inicio: [AREA.areaInicio.min, AREA.areaInicio.max], borde: [AREA.areaBorde.min, AREA.areaBorde.max] } as const;

/** Where a video screen's picture is drawn. `plana` = the flat screen of always (what every video saved before this has); `curva` = a cylinder
 * bent `superficieArco` degrees (positive = concave from the front); `malla` = the mesh called `superficieMalla` of the 3D model `superficieDestino`. */
export const SUPERFICIES = ["plana", "curva", "malla"] as const;
export type FormaSuperficie = (typeof SUPERFICIES)[number];
export const ARCO_MAX = 180;
export const MALLA_NOMBRE_MAX = 64;
const SUPERFICIE = {
  superficie: { kind: "enum", values: SUPERFICIES, default: "plana" }, superficieArco: { kind: "fixed", min: -ARCO_MAX, max: ARCO_MAX, step: 1, default: 0 },
  superficieDestino: { kind: "text", maxBytes: ID.maxBytes, default: "" }, superficieMalla: { kind: "text", maxBytes: MALLA_NOMBRE_MAX, default: "" },
} as const satisfies Fields;
/** A video drawn on its own flat screen, as always. */
export const SIN_SUPERFICIE = { superficie: "plana", superficieArco: 0, superficieDestino: "", superficieMalla: "" } as const;

/** Where a sound comes from. `esfera` = its own sphere, seen while playing; `invisible` = the same place, nothing to see; `altavoz` = a new house
 * speaker placed there; `objeto` = another thing of the world. With the last two the sound goes where that thing goes. */
export const EMISORES = ["esfera", "invisible", "altavoz", "objeto"] as const;
export type Emisor = (typeof EMISORES)[number];
/** The house speaker (activos/casa/altavoz.glb, own work: tools/hacer-altavoz.mjs), by its sha256 as in biblioteca.json (a test keeps the two equal). */
export const ALTAVOZ = "ea2e5a1b48e18f62b0d36f37341bfaa3954a95ceba2c638567ecf35fe02d021a";
/** The farthest a sound may hang from its thing, in the thing's own metres (before its scale). */
export const EMISOR_TOPE = 1000;
const EMISOR_PUNTO = { kind: "fixed", min: -EMISOR_TOPE, max: EMISOR_TOPE, step: 0.001, default: 0 } as const;
const EN_EMISOR = { emisorObjeto: { kind: "text", maxBytes: ID.maxBytes, default: "" }, emisorX: EMISOR_PUNTO, emisorY: EMISOR_PUNTO, emisorZ: EMISOR_PUNTO } as const satisfies Fields;
/** A sound that comes out of nothing but itself, as always. */
export const SIN_EMISOR = { emisorObjeto: "", emisorX: 0, emisorY: 0, emisorZ: 0 } as const;

/** U12: a hole (hueco) is a picture in a frame that waits for a work: its frame's inside, in metres (0 = not a hole). */
const HUECO_M = { kind: "fixed", min: 0, max: 50, step: PASO.pos, default: 0 } as const;
/** U12: the smallest side of a hole, in metres. */
export const HUECO_MIN_M = 0.1;
/** U12: the most pixels per side a picture may have to go in a hole (the server refuses more: limits.json
 * hole_image_px_max). The page makes a bigger one HUECO_PX_PAGINA on its longest side before uploading it. */
export const HUECO_PX_MAX = 4096;
export const HUECO_PX_PAGINA = 2048;
/** U12: the scale (the plane's height, metres; it is as wide as the picture's proportion) that puts a picture of
 * `px` × `py` pixels whole inside a hole of `ancho` × `alto` metres: centred, never distorted, never past the frame
 * (rounded down to the scale's step). Below the smallest scale (ESCALA.min) the picture is too long for that frame: the
 * server refuses it. The server decides with it; the page and agents may use it to preview. */
export function encajar(ancho: number, alto: number, px: number, py: number): number {
  const s = Math.min(alto, (ancho * py) / px);
  return Math.min(ESCALA.max, Number((Math.floor(s / PASO.escala + 1e-6) * PASO.escala).toFixed(2)));
}
/** U12: the smallest scale a thing may have (a picture fitted below it is too long for its frame). */
export const ESCALA_MIN = ESCALA.min;

/** J4: longest link a thing may carry («enlace»), in bytes. */
export const ENLACE_MAX = 300;
/** Loopback hosts: the only ones plain http is allowed for (tests on this machine). */
const ENLACE_LOCAL = new Set(["127.0.0.1", "localhost", "[::1]"]);
/** J4: is this a link a thing may open («clic sobre cosas del mundo»)? "" clears it. Returns why not, or "" when ok:
 * a full https URL (http only for this machine, in tests), no user:password, not longer than ENLACE_MAX bytes. */
export function motivoEnlace(valor: unknown, idioma?: string): string {
  const tx = (clave: string, vars?: Record<string, string | number>) => textoObjetos(idioma, clave, vars);
  const s = String(valor ?? "").trim();
  if (!s) return "";
  if (new TextEncoder().encode(s).length > ENLACE_MAX) return tx("enlace_largo", { max: ENLACE_MAX });
  let u: URL;
  try { u = new URL(s); } catch { return tx("enlace_incompleto"); }
  if (u.username || u.password) return tx("enlace_usuario");
  const local = ENLACE_LOCAL.has(u.hostname.toLowerCase());
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return tx("enlace_https");
  return "";
}

export const objetos = defineFeature({
  id: "objetos",
  entrada: { via: "construir", donde: "Build › Add" },
  encendido: "fija", encendidoMotivo: "it is what the world is built with",
  // v10: fuenteVideo (empty by default) and vincularVideo. No rewrite of v9 saves.
  version: 11, // v11: independent file output; old objects default to auto. v9: the saved state and its wire layout end with a sound's own area (`area*`), where a video is drawn (`superficie*`) and what a sound comes out of (`emisor*`), + the intents area, superficie and emisor; every new field defaults to «as before», so a v8 save needs no rewrite; v8: J18b: + tipo «trazo» and ext up to 5 bytes (the enum and the text grew: new wire layout); T1 (no bump: a server-only event, nothing on the wire or in the saved state): + event hizo; U10: + tipo/ext, oculto, volumen, solido + world box, intent ajustar; U11: + alcance, radio; H5: + grupo (additive); U12: + holes; M6: + colision (additive: solido stays); M22c: + lote (deshacer agrupado); J4: + enlace; giraEje/giraVpm (additive state fields, no bump: a thing that turns by itself, client only); J18b `cupo` + event `cabe` (additive, no bump: the page asks before it uploads a stroke); moverCon (additive intent: one message moves a thing and its companion, no bump); TRE1: + state field trepable and intent trepable; TEX1: + state field tela (additive, no bump: a fabric for the thing, client only) (additive, no bump: which solid faces the climbing piece may climb)
  describe: "Cosas colocadas en el mundo que se quedan (un modelo 3D con su sitio, giro, escala y nombre). Quien tiene permiso de construir las coloca, mueve, duplica, fija, borra y deshace en directo; todos lo ven al momento y sobrevive a los reinicios. Un hueco es un cuadro que espera su obra: se pincha, se elige una imagen y el servidor la encaja.",
  store: { describe: "Por objeto, quién lo colocó y cuándo (`a:<id>`), por persona lo que la IA le colocó hoy (`e:<id>`, IA4), su caja propia si es sólido (`c:<id>`) y, si es un hueco, el cartel al que vuelve al vaciarlo (`v:<id>`); y el contador de ids (`siguiente`). Nunca va a las páginas.", personas: ["a:*", "e:<id>"] },
  state: {
    describe: "Una entrada por objeto (clave = su id). modelo = sha256 del .glb (el fichero está en /a/<sha256>.glb). Giros en grados. decorado = sin nombre a propósito (como alt=\"\"); fijado = no se mueve ni se borra hasta soltarlo. tipo = modelo, imagen, video o sonido (una esfera: dentro se oye el fichero; su radio es la escala); ext = la extensión del fichero (/a/<sha256>.<ext>); oculto = la esfera no se ve al jugar (sí al construir); volumen 0-1; alcance = quién oye un sonido o un vídeo (burbuja, zona, todos); grupo = en qué grupo del mezclador suena (auto, musica, efectos, ambiente; H5); radio = la burbuja de sonido de un vídeo (m); colision = cómo chocan las personas con él (ninguna: se atraviesa; caja: su caja en el mundo; malla: los triángulos del modelo, M6); solido = colision distinta de ninguna (bx0…bz1: su caja en el mundo, la calcula el servidor); huecoAncho × huecoAlto > 0 = es un hueco (U12): una imagen en un marco de ese tamaño (m) que espera su obra; huecoLleno = ya la tiene; giraEje (ninguno, x, y, z) y giraVpm (vueltas por minuto, negativo = al revés) = gira sola sobre ese eje suyo, solo en la página de quien la mira: ni red ni simulación, y quieta con «reducir movimiento», lejos o a tu espalda; tela (ninguna, algodon, lino, lana, vaquero, cuero, terciopelo, lona, pana) = el tejido con que se viste (TEX1): la página lo baja solo cuando una cosa lo lleva; areaForma (`auto` = la esfera de siempre; `esfera`, `cupula`, `cilindro`), areaAltura (m, solo el cilindro), areaEscucha (`espacial`, `uniforme`), areaInicio (0-1) y areaBorde (m) = el área propia de un sonido (verbo `area`): fuera de ella no se oye; superficie (`plana`, `curva`, `malla`), superficieArco (grados), superficieDestino (id de un modelo 3D) y superficieMalla (nombre de una malla suya; texto de quien hizo el modelo, no es de fiar) = dónde se ve la imagen de un vídeo (verbo `superficie`); emisorObjeto (id de otro objeto; vacío = ninguno) y emisorX, emisorY, emisorZ (metros en los ejes de ese objeto, antes de su escala) = de qué objeto sale un sonido y de qué punto suyo (verbo `emisor`): su x, y, z las calcula el servidor cada vez que ese objeto se mueve, y si se borra el sonido se queda donde estaba, suelto.",
    fields: { modelo: { kind: "text", maxBytes: 64 }, ...DONDE, nombre: NOMBRE, decorado: { kind: "bool", default: true }, fijado: { kind: "bool", default: false }, animar: { kind: "bool", default: true },
      tipo: TIPO, ext: EXT, oculto: { kind: "bool", default: false }, volumen: VOLUMEN, solido: { kind: "bool", default: false }, colision: COLISION, ...CAJA, alcance: ALCANCE, radio: RADIO, grupo: GRUPO,
      huecoAncho: HUECO_M, huecoAlto: HUECO_M, huecoLleno: { kind: "bool", default: false }, trepable: { kind: "bool", default: false },
      enlace: { kind: "text", maxBytes: ENLACE_MAX, default: "" }, giraEje: GIRA_EJE, giraVpm: GIRA_VPM, tela: TELA, ...AREA, ...SUPERFICIE, ...EN_EMISOR,
      fuenteVideo: { ...ID, default: "" }, salidaVideo: { kind: "enum", values: ["auto", "imagen", "audio", "ambos"], default: "auto" } },
    card: { role: "objeto", name: "{nombre}", at: ["x", "z"], actions: ["mover", "girar", "duplicar", "borrar"] },
    persist: true,
    tolerant: true, // ids come from the `siguiente` counter and are never reused
  },
  intents: {
    colocar: {
      reserved: { tool: "colocar" },
      describe: "Poner en el mundo un modelo (por su sha256) de la biblioteca o subido a este servidor (H9: PUT /a/<sha256>.glb) en un sitio. Sin nombre, tiene que ir decorado: true.",
      spoken: "colocar un objeto",
      fields: explica({ modelo: { kind: "text", maxBytes: 64 }, x: X, y: Y, z: X, ry: GIRO, nombre: NOMBRE, decorado: { kind: "bool", default: true }, tipo: TIPO, ext: EXT, op: { kind: "int", min: 0, max: 65535, default: 0 } }, { modelo: "sha256 (64 hex) del archivo en este servidor o la biblioteca", x: "x en metros (este-oeste)", y: "altura en metros", z: "z en metros (norte-sur)", ry: "giro sobre el eje y (vertical), en grados", nombre: "nombre que leen lectores y agentes", decorado: "true = adorno sin nombre", tipo: "clase de cosa que es el archivo", ext: "extensión del archivo sin punto (glb, png…)", op: "número de tu petición para no repetirla si la reenvías; 0 = sin él" }),
    },
    mover: { reserved: { tool: "mover" }, describe: "Poner un objeto en otro sitio, con otro giro y otra escala (todo a la vez, como lo deja el gizmo). M22c: `lote` agrupa varios movimientos (de objetos distintos) en un solo paso de deshacer.", spoken: "mover un objeto", fields: explica({ id: ID, ...DONDE, lote: LOTE }, { id: "id del objeto (su clave en el estado)", x: "x en metros (este-oeste)", y: "altura en metros", z: "z en metros (norte-sur)", rx: "giro sobre el eje x, en grados", ry: "giro sobre el eje y (vertical), en grados", rz: "giro sobre el eje z, en grados", sx: "escala en x (1 = tamaño del archivo)", sy: "escala en y (alto), 1 = original", sz: "escala en z, 1 = original", lote: "marca común para deshacer varios cambios de una vez; vacío = suelto" }), rate: { perSecond: 10, burst: 20 } },
    moverCon: { reserved: { tool: "mover" }, describe: "Mover un objeto Y a su compañero de una sola vez (una pieza que va pegada y cambia por su cuenta: la boca de una criatura, un ala, una puerta): `con` toma el mismo sitio, giro y escala (x, y, z, rx, ry, rz, sx, sz) y solo su altura de escala es suya (`syCon`). Cuesta un solo mensaje y un solo paso de deshacer, no dos. Mismo permiso y mismo tope que `mover`.", spoken: "mover un objeto con su pieza", fields: explica({ id: ID, ...DONDE, con: ID, syCon: ESCALA, lote: LOTE }, { id: "id del objeto (su clave en el estado)", x: "x en metros (este-oeste)", y: "altura en metros", z: "z en metros (norte-sur)", rx: "giro sobre el eje x, en grados", ry: "giro sobre el eje y (vertical), en grados", rz: "giro sobre el eje z, en grados", sx: "escala en x (1 = tamaño del archivo)", sy: "escala en y (alto), 1 = original", sz: "escala en z, 1 = original", con: "id del compañero que se mueve igual (su clave en el estado)", syCon: "escala en y del compañero", lote: "marca común para deshacer varios cambios de una vez; vacío = solo agrupa la pareja" }), rate: { perSecond: 10, burst: 20 } },
    girar: { describe: "Girar un objeto sobre sí mismo (grados; positivo = a la izquierda vista desde arriba).", spoken: "girar un objeto", fields: explica({ id: ID, grados: GIRO }, { id: "id del objeto (su clave en el estado)", grados: "cuánto girar, en grados; positivo = izquierda visto desde arriba" }) },
    trepable: { describe: "Marcar un objeto sólido como trepable (o quitarle la marca): con el trepar del mundo encendido, quien empuja contra sus caras sube por ellas y pasa por encima. Mismo permiso que `ajustar`; hace falta que sea sólido (caja o malla).", spoken: "marcar un objeto como trepable", fields: explica({ id: ID, trepable: { kind: "bool" } }, { id: "id del objeto (su clave en el estado)", trepable: "true = se puede trepar, false = quitar la marca" }) },
    duplicar: { describe: "Hacer una copia de un objeto un metro al lado.", spoken: "duplicar un objeto", fields: explica({ id: ID, op: { kind: "int", min: 0, max: 65535, default: 0 } }, { id: "id del objeto (su clave en el estado)", op: "número de tu petición para no repetirla si la reenvías; 0 = sin él" }) },
    borrar: { reserved: { tool: "borrar" }, describe: "Quitar un objeto del mundo. M22c: `lote` agrupa el borrado de varios en un solo paso de deshacer.", spoken: "borrar un objeto", fields: explica({ id: ID, lote: LOTE }, { id: "id del objeto (su clave en el estado)", lote: "marca común para deshacer varios cambios de una vez; vacío = suelto" }) },
    fijar: { describe: "Fijar un objeto (nadie lo mueve ni lo borra) o soltarlo. M22c: `lote` agrupa varios en un solo paso de deshacer.", spoken: "fijar un objeto", fields: explica({ id: ID, fijado: { kind: "bool" }, lote: LOTE }, { id: "id del objeto (su clave en el estado)", fijado: "true = nadie lo mueve ni borra, false = soltar", lote: "marca común para deshacer varios cambios de una vez; vacío = suelto" }) },
    nombrar: { describe: "Ponerle nombre a un objeto (lo que dice el lector de pantalla y leen los agentes), o marcarlo como decorado.", spoken: "poner nombre a un objeto", fields: explica({ id: ID, nombre: NOMBRE, decorado: { kind: "bool", default: false } }, { id: "id del objeto (su clave en el estado)", nombre: "nombre nuevo, lo leen lectores y agentes", decorado: "true = adorno sin nombre" }) },
    ajustar: {
      describe: "U10: lo que no es sitio ni nombre: oculto (una esfera de sonido que no se ve al jugar), volumen 0-1 (sonido y vídeo), alcance (burbuja: solo dentro; zona: toda la zona; todos: todo el mundo), grupo (H5: musica, efectos, ambiente o auto = el defecto del motor; es el deslizador de Ajustes → Sonido que lo baja), radio de la burbuja de un vídeo en metros, colision (M6: ninguna, caja o malla; malla solo para un modelo), solido (= colision caja, se mantiene por las páginas de antes; bx0…bz1 = la caja del modelo sin escalar, en sus propios ejes, la que mide la página al cargarlo; caja y malla la necesitan) y enlace (J4: la dirección que abre un clic sobre la cosa, en pestaña nueva, tras confirmar; vacío = no abre nada).",
      spoken: "ajustar un objeto",
      fields: explica({ id: ID, oculto: { kind: "bool", default: false }, volumen: VOLUMEN, solido: { kind: "bool", default: false }, colision: COLISION, ...CAJA, alcance: ALCANCE, radio: RADIO, grupo: GRUPO, enlace: { kind: "text", maxBytes: ENLACE_MAX, default: "" } }, { id: "id del objeto (su clave en el estado)", oculto: "true = no se ve al jugar", volumen: "volumen de sonido o vídeo, 0..1", solido: "true = colisión de caja (forma antigua de colision)", colision: "cómo choca con la gente: ninguna, caja o malla (solo modelos)", bx0: "caja del modelo sin escalar: x mínima, en metros", by0: "caja: y mínima, en metros", bz0: "caja: z mínima, en metros", bx1: "caja: x máxima, en metros", by1: "caja: y máxima, en metros", bz1: "caja: z máxima, en metros", alcance: "quién lo oye: burbuja, zona o todos", radio: "radio en metros de la burbuja de sonido de un vídeo", grupo: "deslizador de volumen que lo baja", enlace: "dirección que abre un clic (pide confirmar); vacío = ninguna" }),
    },
    hueco: {
      describe: "U12: hacer de una imagen un hueco: el marco de ancho × alto metros (lo de dentro) donde quien construye pone su obra (rellenar). La imagen que tiene ahora es el cartel al que vuelve al vaciarlo. 0 × 0 = deja de ser hueco.",
      spoken: "hacer un hueco",
      fields: explica({ id: ID, ancho: HUECO_M, alto: HUECO_M }, { id: "id del objeto (su clave en el estado)", ancho: "ancho interior del marco en metros; ancho y alto a 0 = deja de ser hueco", alto: "alto interior del marco en metros" }),
    },
    rellenar: {
      describe: "U12: poner en un hueco una imagen subida a este servidor (H9: PUT /a/<sha256>.<ext>; png, jpg o webp, hasta 4096 px por lado). El servidor mide sus píxeles y la encaja entera en el marco, centrada y sin deformarla. Vale aunque el hueco esté fijado: no se mueve, cambia su imagen. nombre = el título de la obra (vacío: se queda el nombre que tenía).",
      spoken: "poner una obra en un hueco",
      fields: explica({ id: ID, modelo: { kind: "text", maxBytes: 64 }, ext: EXT, nombre: NOMBRE }, { id: "id del objeto (su clave en el estado)", modelo: "sha256 (64 hex) de la imagen subida", ext: "extensión de la imagen: png, jpg o webp", nombre: "nombre de la obra" }),
    },
    vaciar: { describe: "U12: quitar la obra de un hueco: vuelve su cartel, con su nombre.", spoken: "vaciar un hueco", fields: explica({ id: ID }, { id: "id del objeto (su clave en el estado)" }) },
    reiniciar: { confirm: "removes ALL built objects, other people's too", describe: "Restaurar el mundo: quitar todos los objetos (también los fijados) y volver a plantar lo que el mundo trae de nacimiento (en el espacio base, el logo y el moñoni). No se puede deshacer. Solo quien puede construir.", spoken: "restaurar los objetos del mundo", fields: {}, rate: { perSecond: 1, burst: 2 } },
    asentar: { describe: "B4: posar todos los objetos en el suelo que hay ahora, a la misma altura sobre él que tenían (se hace solo al cambiar el suelo; esto lo fuerza). Solo quien puede construir.", spoken: "asentar los objetos en el suelo", fields: {}, rate: { perSecond: 1, burst: 2 } },
    cupo: { describe: "J18b: antes de subir un trazo, preguntar si cabe: el servidor contesta `cabe` o, si ya no hay sitio (tus 40 trazos, o los triángulos del mundo), `rechazado` con el porqué. No coloca nada. `puntos` = los del trazo que se iba a subir.", spoken: "preguntar si cabe un trazo", fields: explica({ puntos: { kind: "int", min: 1, max: 600 } }, { puntos: "número de puntos del trazo que vas a subir" }), rate: { perSecond: 10, burst: 20 } },
    deshacer: { reserved: { tool: "deshacer" }, describe: "Deshacer el último cambio que hiciste en el mundo.", spoken: "deshacer", fields: {} },
    encargo: {
      reserved: { why: "only for the AIs that live in the world" },
      describe: "IA4: solo para una IA habitante que construye (escalón 4): empezar (por = la entidad de la persona que se lo pide, tope = lo más que le coloca a esa persona por día UTC, 1–1000) o terminar (por = -1) un encargo. Mientras dura (10 s, se renueva), lo que esa IA coloca, mueve o borra lo comprueba el servidor con el permiso de la persona (además del suyo), queda firmado por la persona y entra en SU pila de deshacer: la persona lo puede deshacer. Contesta `hecho` (accion encargo; `abierto` = si el encargo queda abierto) o `rechazado`; ambos devuelven `op`, el número de operación que puso quien pide (0 = ninguno): repetirlo no repite nada. Nadie más puede usarlo.",
      spoken: "construir a petición de una persona",
      fields: explica({ por: { kind: "int", min: -1, max: 65535, default: -1 }, tope: { kind: "int", min: 0, max: ENCARGO_TOPE_MAX, default: 0 }, op: { kind: "int", min: 0, max: 65535, default: 0 } }, { por: "entidad de quien encarga; -1 = terminar el encargo", tope: "1-1000 cosas colocadas por esa persona y día (UTC); sin uso al terminar", op: "número de tu petición para no repetirla si la reenvías; 0 = sin él" }),
      rate: { perSecond: 4, burst: 8 },
    },
    rehacer: { describe: "Volver a hacer lo último que deshiciste (hasta que hagas un cambio nuevo).", spoken: "rehacer", fields: {} },
    area: {
      describe: "Dar a un sonido su propia área: forma (`esfera` centrada en él; `cupula` o `cilindro` de pie sobre él; `auto` = la esfera de siempre), radio, altura del cilindro, escucha (`espacial`: viene de donde está la fuente y baja con la distancia; `uniforme`: igual en toda el área, sin dirección), inicio (parte del radio desde la que empieza a bajar, solo `espacial`) y borde suave. Fuera del área no se oye, tampoco en otra planta. Mande todos los campos: el que falte toma su valor por defecto. Mismo permiso que `ajustar`; el volumen, quién lo oye y si se ve van en `ajustar`.",
      spoken: "ajustar el área de un sonido",
      fields: explica({ id: ID, ...AREA, radio: { kind: "fixed", min: 0, max: ESCALA.max, step: PASO.escala, default: 0 } }, {
        id: "id del objeto (su clave en el estado)", areaForma: "forma del área: `auto`, `esfera`, `cupula` o `cilindro`", areaAltura: "altura del cilindro, en metros",
        areaEscucha: "`espacial` (con dirección) o `uniforme` (igual en toda el área)", areaInicio: "parte del radio (0..1) desde la que empieza a bajar el volumen; solo `espacial`",
        areaBorde: "anchura del borde suave, en metros; 0 = se corta en el borde", radio: "radio del área, en metros; 0 = dejar el que tiene" }),
    },
    vincularVideo: {
      describe: "Mostrar en una pantalla el archivo de otra, sin repetir el sonido. Requiere poder editar ambas. No comparte capturas ni páginas web.",
      spoken: "vincular una pantalla a un vídeo",
      fields: explica({ id: ID, fuente: ID }, { id: "id de la pantalla de destino", fuente: "id de la pantalla de origen; vacío para volver al archivo propio" }),
    },
    salidaVideo: {
      describe: "Elegir imagen, sonido o ambos para una salida de archivo vinculada. No controla capturas.",
      spoken: "elegir salida audiovisual",
      fields: explica({ id: ID, modo: { kind: "enum", values: ["auto", "imagen", "audio", "ambos"] } },
        { id: "id de la pantalla vinculada", modo: "auto, imagen, audio o ambos" }),
      rate: { perSecond: 2, burst: 4 },
    },
    seguirVideos: {
      describe: "Recibir el reloj de los archivos vinculados de la zona durante esta conexión, sin controlarlos.",
      spoken: "seguir la reproducción de las pantallas", fields: {}, rate: { perSecond: 1, burst: 2 },
    },
    mandarVideo: {
      describe: "Reproducir, pausar o situar un archivo de vídeo vinculado para la zona. Requiere poder editar el origen y todas las salidas.",
      spoken: "controlar el vídeo vinculado",
      fields: explica({ id: ID, accion: { kind: "enum", values: ["play", "pausa", "posicion"] }, ms: { kind: "int", min: 0, max: MS_MAX, default: 0 } },
        { id: "id del origen vinculado", accion: "play, pausa o posicion", ms: "posición absoluta en milisegundos, solo para posicion" }),
      rate: { perSecond: 4, burst: 8 },
    },
    superficie: {
      describe: "Elegir dónde se ve la imagen de un vídeo: `plana` (la pantalla de siempre), `curva` (un cilindro de `superficieArco` grados) o `malla` (la malla `superficieMalla` del modelo 3D `superficieDestino`, que tiene que tener UV). Mande todos los campos. Hace falta poder cambiar los dos objetos, el vídeo y el modelo, con el mismo permiso que `ajustar`; una malla solo muestra un vídeo. El sonido sigue saliendo del sitio del vídeo.",
      spoken: "elegir la superficie de un vídeo",
      fields: explica({ id: ID, ...SUPERFICIE }, {
        id: "id del vídeo (su clave en el estado)", superficie: "`plana`, `curva` o `malla`", superficieArco: "grados de la curva, de -180 a 180; positivo = cóncava vista de frente; solo `curva`",
        superficieDestino: "id del modelo 3D que muestra el vídeo; solo `malla`", superficieMalla: "nombre de la malla dentro de ese modelo; solo `malla`" }),
    },
    emisor: {
      describe: "Elegir de dónde sale un sonido: `esfera` (su propia esfera, que se ve al jugar), `invisible` (el mismo sitio, sin nada que ver), `altavoz` (pone allí un altavoz de la casa y el sonido sale de él) u `objeto` (sale del objeto `objeto`, que ya está en el mundo). Con los dos últimos el sonido va donde vaya ese objeto; si el objeto se borra, el sonido se queda donde estaba, suelto. Hace falta poder cambiar los dos, el sonido y el objeto, con el mismo permiso que `ajustar`. Volumen y alcance van en `ajustar`; la forma del área, en `area`.",
      spoken: "elegir de dónde sale un sonido",
      fields: explica({ id: ID, emisor: { kind: "enum", values: EMISORES, default: "esfera" }, objeto: { ...ID, default: "" } }, {
        id: "id del sonido (su clave en el estado)", emisor: "`esfera`, `invisible`, `altavoz` u `objeto`", objeto: "id del objeto del que sale; solo `objeto`" }),
    },
    sustituirVideo: {
      describe: "Cambiar el archivo de una pantalla independiente, conservando su tamaño. Se puede deshacer en el editor.",
      spoken: "sustituir el vídeo de esta pantalla",
      fields: explica({ id: ID, anterior: { kind: "text", maxBytes: 69 }, modelo: { kind: "text", maxBytes: 64 },
        ext: { kind: "enum", values: EXTENSIONES.video }, proporcion: { kind: "int", min: 1, max: 1000000000 }, op: { kind: "int", min: 1, max: 65535 } },
        { id: "pantalla elegida", anterior: "archivo actual (sha256.ext)", modelo: "sha256 del vídeo subido", ext: "mp4 o webm",
          proporcion: "proporción anterior dividida por la nueva, en millonésimas", op: "número de solicitud para confirmar el cambio" }),
      rate: { perSecond: 2, burst: 4 },
    },
  },
  events: {
    camaraMundo: { describe: "Vista virtual del mundo para pantallas locales, sin captura personal.",
      fields: { datos: { kind: "text", maxBytes: 512 }, resto: { kind: "text", maxBytes: 512, default: "" } }, announce: "silent" },
    relojVideo: { describe: "Posición de un archivo vinculado en el tick del servidor. Solo durante la sesión.",
      fields: { id: ID, sonando: { kind: "bool" }, desde: { kind: "int", min: 0, max: TICK_MAX }, ms: { kind: "int", min: 0, max: MS_MAX }, archivo: { kind: "text", maxBytes: 69, default: "" } }, announce: "silent" },
    permiso: { describe: "Lo que puedes hacer aquí (llega al entrar y al identificarte).", fields: { construir: { kind: "bool" } }, announce: "silent" },
    hecho: { describe: "Tu cambio se hizo: el objeto que tocó (para seleccionarlo).", fields: { id: ID, accion: { kind: "enum", values: ["colocar", "mover", "girar", "duplicar", "borrar", "fijar", "nombrar", "deshacer", "rehacer", "ajustar", "hueco", "rellenar", "vaciar", "reiniciar", "asentar", "encargo"] }, op: { kind: "int", min: 0, max: 65535, default: 0 }, abierto: { kind: "bool", default: false } }, announce: "silent" },
    hizo: { describe: "Solo para las funciones del servidor (alcance «server»): quién (quien = su entidad) hizo qué con qué objeto, a la vez que se le dice a él con `hecho`. Para un mover, mueve/gira/escala dicen qué cambió de verdad; para un ajustar, oculto = que el objeto quedó oculto al jugar. Ninguna página lo recibe.", fields: { quien: { kind: "int", min: 0, max: 65535 }, id: ID, accion: { kind: "enum", values: ["colocar", "mover", "girar", "duplicar", "borrar", "fijar", "nombrar", "deshacer", "rehacer", "ajustar", "hueco", "rellenar", "vaciar", "reiniciar", "vincula_video", "desvincula_video", "reanuda_video", "pausa_video", "situa_video", "area_sonido", "superficie_video"] }, mueve: { kind: "bool", default: false }, gira: { kind: "bool", default: false }, escala: { kind: "bool", default: false }, oculto: { kind: "bool", default: false } }, announce: "silent" },
    cabe: { describe: "J18b: contesta a `cupo`: el trazo cabe (puedes subir su fichero y colocarlo).", fields: { puntos: { kind: "int", min: 1, max: 600 } }, announce: "silent" },
    aviso: { describe: "SOL1: tu cambio SÍ se hizo, pero tiene un efecto que no esperabas: hay más cosas sólidas que las que respeta la simulación (se atraviesan). Dice cuántas y cómo arreglarlo.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "aviso", importance: 1 } },
    rechazado: { describe: "Tu cambio no se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 }, op: { kind: "int", min: 0, max: 65535, default: 0 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    tuyos: { describe: "Solo para una IA, y solo a ella: ids (separados por comas) de objetos que ha puesto ella. Llega al entrar y al colocar; con eso `mirar` dice «tuyo» o «de otro». No nombra a nadie.", fields: { ids: { kind: "text", maxBytes: 512 } }, announce: "silent" },
    experimento: { describe: "Current group phase and trigger ids for builders only.", announce: "silent",
      fields: { id: ID, iniciar: ID, pausar: ID, reiniciar: ID, cerrar: ID, fase: { kind: "enum", values: ["sinDatos", "iniciar", "pausar", "reiniciar", "cerrar"] }, sinReloj: { kind: "bool" } } },
  },
});
