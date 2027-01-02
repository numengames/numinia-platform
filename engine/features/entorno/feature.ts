// entorno — declaration (H4: sky and wind, plus the ground of H4/«tierra» and tone/exposure
// of H12). One state entry per zone (key "zona", no `at`: the sky is seen from everywhere), saved (S4). The format of
// the files a world ships (`entorno@1`, nested and readable) lives in esquema.ts; on the wire it is these flat fields.
// Whoever may build (api.puede "construir") changes it live with a preset or fine values; every page applies it at once.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";
import type { Fields } from "../../packages/feature/src/index.ts";

/** Named environments (presets.json). «propio» = adjusted by hand after a preset. */
/** «jardín» is the house look (STD-023: the Mediterranean garden — Verdemar sky over an Arena horizon, a warm haze). */
export const PRESETS = ["día", "amanecer", "atardecer", "noche", "niebla", "tormenta", "nublado", "jardín"] as const;
/** «ninguno» = a world with no ground at all (floating islands): no plane, no grid, the sky above AND below, no flat floor in the simulation
 * (a fall ends in the void of `sueloMinimo`, 100 m down if the world says none). Last, so the default stays «hierba». */
export const SUELOS = ["hierba", "tierra", "arena", "roca", "nieve", "liso", "ninguno"] as const;
/** The shape of the flat floor: «plano» (endless, as always) or «disco» (round, `sueloRadio` metres around the origin; past its edge you fall). */
export const SUELO_FORMAS = ["plano", "disco"] as const;
export const DISCO_RADIO_MIN = 5, DISCO_RADIO_MAX = 1900;
/** The height of the water surface, metres (entorno.json `agua.nivel`). */
export const AGUA_NIVEL_MIN = -500, AGUA_NIVEL_MAX = 500;
/** Swim zones (entorno.json `agua.zonas`): how many, the side of one (m) and how far its centre may be. Eight, not more: `ajustar` carries
 * every field, and with full paths and pictures its frame must stay under WS_FRAME_MAX (1024) or the server closes the connection. */
export const AGUA_ZONAS_MAX = 8, AGUA_ZONAS_BYTES = 272, AGUA_LADO_MIN = 1, AGUA_LADO_MAX = 4000, AGUA_XZ_MAX = 2000;
export const CIELOS = ["atmosfera", "degradado", "color"] as const;
/** P1: the views a person may start in. «tercera» first: it is the house's, and an enum's default is its first value. */
export const CAMARA_INICIOS = ["tercera", "primera"] as const;
export const CAMARA_MAX_MIN = 1, CAMARA_MAX_MAX = 20;
/** The world's pace (entorno.json `movimiento`): walking and running speed in m/s, and the camera's field of view in degrees.
 * The speed cap comes from the collision code: `step` tests only where a body ENDS each tick (no sweep), and a body is BODY_RADIUS = 0.35 m
 * wide each side. A wall of ANY thickness is caught while one tick's move stays under that radius: 0.35 m x TICK_HZ 20 = 7 m/s. 6 m/s
 * (0.3 m/tick) leaves 0.05 m for a push's impulse. At the old 20 m/s (1 m/tick) a wall thinner than 1.7 m could be skipped. */
export const MOV_ANDAR_MIN = 0.5, MOV_ANDAR_MAX = 6, MOV_CORRER_MIN = 0.5, MOV_CORRER_MAX = 6, MOV_FOV_MIN = 30, MOV_FOV_MAX = 110;
/** The wire's steps for the pace (see CAMPOS): `leerMovimiento` rounds to them so the sim and the page see the same number. */
export const MOV_VEL_PASO = 0.1, MOV_FOV_PASO = 1;
export const TONOS = ["agx", "aces", "neutro", "ninguno"] as const;
/** The zone's only state key (M16 will bring several zones per world). */
export const ZONA = "zona";

/** Room for CAMINOS_MAX paths of "-1960.25,-1960.25,-1960.25,-1960.25;" (36 bytes): a text field holds at most 512. */
export const CAMINOS_MAX = 14, CAMINOS_BYTES = 512;
const COLOR = { kind: "int", min: 0, max: 0xffffff } as const;
const FICHERO = { kind: "text", maxBytes: 72, default: "" } as const; // "<sha256>.<ext>" of a file in /a/, or ""
/** U14: the highest map cut (m above the ground). The map's camera flies at 80 m: a cut stays well under it. */
export const CORTE_MAX = 60;

/** The environment as it travels and is saved. Names are the contract with render (packages/render/src/entorno.ts). */
export const CAMPOS: Fields = {
  preset: { kind: "enum", values: [...PRESETS, "propio"], default: "día" },
  cielo: { kind: "enum", values: CIELOS, default: "atmosfera" },
  cieloArriba: { ...COLOR, default: 0x5d8fc9 },
  cieloHorizonte: { ...COLOR, default: 0xc9d8e4 },
  imagen: FICHERO,
  hdr: FICHERO,
  turbidez: { kind: "fixed", min: 0, max: 20, step: 0.1, default: 2 },
  nubes: { kind: "fixed", min: 0, max: 1, step: 0.01, default: 0.3 },
  hora: { kind: "fixed", min: 0, max: 24, step: 0.05, default: 12 },
  solHora: { kind: "bool", default: false },
  ciclo: { kind: "fixed", min: 0, max: 1440, step: 0.5, default: 0 },
  /** D-076: this world lets a player, if they accept, see the sun where they really are (the page asks the browser for the place; nothing leaves it). */
  solReal: { kind: "bool", default: false },
  solAltura: { kind: "fixed", min: -90, max: 90, step: 0.1, default: 45 },
  solRumbo: { kind: "fixed", min: -180, max: 180, step: 0.1, default: 30 },
  solIntensidad: { kind: "fixed", min: 0, max: 20, step: 0.01, default: 3 },
  solColor: { ...COLOR, default: 0xfff4e0 },
  ambiente: { kind: "fixed", min: 0, max: 10, step: 0.01, default: 1 },
  ambienteCielo: { ...COLOR, default: 0xbcd6ee },
  ambienteSuelo: { ...COLOR, default: 0x6b5a45 },
  nieblaCerca: { kind: "fixed", min: 0, max: 5000, step: 0.5, default: 60 },
  nieblaLejos: { kind: "fixed", min: 0, max: 5000, step: 0.5, default: 380 },
  nieblaColor: { ...COLOR, default: 0xc9d8e4 },
  nieblaAuto: { kind: "bool", default: true },
  vientoRumbo: { kind: "fixed", min: -180, max: 180, step: 1, default: 45 },
  vientoFuerza: { kind: "fixed", min: 0, max: 40, step: 0.1, default: 2 },
  suelo: { kind: "enum", values: SUELOS, default: "hierba" },
  sueloColor: { ...COLOR, default: 0xffffff },
  sueloEscala: { kind: "fixed", min: 0.1, max: 20, step: 0.05, default: 1 },
  // The shape of the ground (entorno.json `suelo.forma` + `suelo.radio`), the world's file's like the camera: no panel moves it (server.ts DE_ARCHIVO).
  // «disco»: the flat floor ends `sueloRadio` m from the origin and the simulation holds nobody past it (a fall, then the return to the spawn point).
  // The render draws the same disc with a visible edge (packages/render/src/entorno.ts): it reads these two keys, it defines none of its own.
  sueloForma: { kind: "enum", values: SUELO_FORMAS, default: "plano" },
  sueloRadio: { kind: "fixed", min: 0, max: DISCO_RADIO_MAX, step: 0.5, default: 0 },
  tono: { kind: "enum", values: TONOS, default: "neutro" },
  exposicion: { kind: "fixed", min: 0.05, max: 8, step: 0.01, default: 1 },
  hitos: { kind: "bool", default: true },
  rejilla: { kind: "bool", default: false },
  // U14: the maps cut the world at this height (m), like an architect's floor plan; 0 = not cut (the roofs show)
  mapaCorte: { kind: "fixed", min: 0, max: CORTE_MAX, step: 0.1, default: 0 },
  // P1: the world's camera (entorno.json `camara` and `aparicion.giro`), the world's file's like `mapaCorte`: the server puts the file's
  // values back on every change, so no panel moves them. camaraInicio = the view a person gets on arrival; camaraMax = the farthest the
  // third-person camera goes (m, 0 = no cap); llegadaGira + llegadaGiro = the heading faced on arrival (degrees, `pnj@1.giro`), only when llegadaGira.
  camaraInicio: { kind: "enum", values: CAMARA_INICIOS, default: "tercera" },
  camaraMax: { kind: "fixed", min: 0, max: CAMARA_MAX_MAX, step: 0.1, default: 0 },
  llegadaGira: { kind: "bool", default: false },
  llegadaGiro: { kind: "fixed", min: -180, max: 180, step: 0.1, default: 0 },
  // The world's pace (entorno.json `movimiento`), the file's like the camera. 0 = the house's (walk 1.5 m/s, run 4 m/s, field of view 60°).
  movAndar: { kind: "fixed", min: 0, max: MOV_ANDAR_MAX, step: 0.1, default: 0 },
  movCorrer: { kind: "fixed", min: 0, max: MOV_CORRER_MAX, step: 0.1, default: 0 },
  movFov: { kind: "fixed", min: 0, max: MOV_FOV_MAX, step: 1, default: 0 },
  // Glowing paths on the floor (entorno.json `caminos`, `caminosColor`): the world's file's too. `caminos` = "x1,z1,x2,z2;x1,z1,x2,z2" (metres), the
  // page draws one thin strip per path with a pulse of light running along it (packages/render/src/caminos.ts). Empty = none.
  caminos: { kind: "text", maxBytes: CAMINOS_BYTES, default: "" },
  caminosColor: { ...COLOR, default: 0x7fe8ff },
  // The fill light of the tiers drawn without HDR light (headset, phone), apart from `ambiente`. 0 = the same as `ambiente`.
  ambienteSinHdr: { kind: "fixed", min: 0, max: 10, step: 0.01, default: 0 },
  // The world's water surface for the simulation (entorno.json `agua.nivel`): the world's file's, like the disc. false = no water, nobody swims.
  // It is one flat level: where the ground is 1.2 m or more under it people swim. It draws nothing by itself.
  agua: { kind: "bool", default: false },
  aguaNivel: { kind: "fixed", min: AGUA_NIVEL_MIN, max: AGUA_NIVEL_MAX, step: 0.01, default: 0 },
  // The rectangles that water is limited to (entorno.json `agua.zonas`), "x,z,width,depth;…" in metres. Empty = the whole world.
  aguaZonas: { kind: "text", maxBytes: AGUA_ZONAS_BYTES, default: "" },
  // Local footsteps affect water, paths and grass only when the world opts in.
  reactivo: { kind: "bool", default: false },
  // Lean the hemisphere fill towards the sun. Zero keeps the vertical axis.
  ambienteRelieve: { kind: "fixed", min: 0, max: 1, step: 0.01, default: 0 },
};

export const entorno = defineFeature({
  id: "entorno",
  entrada: { via: "construir", donde: "Environment" },
  encendido: "fija", encendidoMotivo: "every world has a sky, a light and a ground",
  version: 2,
  level: "base",
  describe: "El entorno de la zona: cielo, sol, luz, niebla, viento, suelo y exposición. Llega a todos al entrar; quien tiene permiso de construir lo cambia en directo (una IA, solo con el sí del dueño del mundo) con un preset (día, atardecer, noche, niebla, tormenta…) o con valores finos.",
  state: {
    describe: "Una sola entrada, «zona». Colores en entero 0xRRGGBB; ángulos en grados (altura del sol sobre el horizonte, rumbo desde el norte hacia el este); niebla en metros (lejos 0 = sin niebla; nieblaAuto = su color sale del horizonte del cielo); viento en m/s; sueloEscala 1 = cada textura a su tamaño (suelos.json); suelo «ninguno» = sin suelo (cielo arriba y abajo; quien pisa el vacío cae hasta sueloMinimo); sueloForma «disco» = el suelo llano acaba a sueloRadio metros del origen y quien lo pasa cae y vuelve al punto de aparición (del fichero del mundo, ningún panel lo mueve); caminos = tiras de luz sobre el suelo, «x1,z1,x2,z2;…» en metros, las del archivo del mundo; imagen y hdr = «<sha256>.<ext>» de /a/ o vacío (vacío: la luz sale del propio cielo); ambienteSinHdr = luz de relleno de los niveles sin luz HDR (gafas, móvil), 0 = la de ambiente; agua true = hay agua para nadar con la superficie a aguaNivel metros, en todo el mundo o solo en aguaZonas, «x,z,ancho,largo;…» en metros (del fichero del mundo; no se dibuja sola); mapaCorte = altura en metros a la que el minimapa y el mapa cortan el mundo, como el plano de un edificio (0 = sin corte: se ven los tejados).",
    fields: { ...CAMPOS, fisica: { kind: "text", maxBytes: 512, default: "" } },
    persist: true,
  },
  intents: {
    preset: { describe: "Poner un entorno con nombre (día, amanecer, atardecer, noche, niebla, tormenta, nublado, jardín). El suelo se queda como estaba.", spoken: "cambiar el entorno", fields: explica({ nombre: { kind: "enum", values: PRESETS } }, { nombre: "nombre del entorno de la casa" }) },
    ajustar: { wholeEntry: { key: "zona", fixed: { preset: "propio" } }, describe: "Poner el entorno con todos sus valores (lo que muestran los deslizadores). Para cambiar uno, lee el estado «zona», cambia ese campo y envíalo entero.", spoken: "ajustar el entorno", fields: explica(CAMPOS, { preset: "nombre del entorno del que partes; «propio» = valores a mano", cielo: "tipo de cielo: atmósfera, degradado o color", cieloArriba: "color del cielo arriba, 0xRRGGBB", cieloHorizonte: "color del cielo en el horizonte, 0xRRGGBB", imagen: "imagen de cielo «<sha256>.<ext>» de /a/, o vacío", hdr: "luz HDR «<sha256>.<ext>» de /a/, o vacío (la del cielo)", turbidez: "bruma de la atmósfera, 0..20", nubes: "cobertura de nubes, 0..1", hora: "hora del día, 0..24", solHora: "true = el sol lo coloca la hora", ciclo: "minutos reales que dura un día; 0 = la hora no avanza", solReal: "true = el jugador puede ver el sol de donde está de verdad", solAltura: "altura del sol sobre el horizonte, en grados", solRumbo: "rumbo del sol en grados, desde el norte hacia el este", solIntensidad: "intensidad de la luz del sol", solColor: "color del sol, 0xRRGGBB", ambiente: "intensidad de la luz de relleno", ambienteCielo: "color de la luz de relleno desde arriba, 0xRRGGBB", ambienteSuelo: "color de la luz de relleno desde abajo, 0xRRGGBB", nieblaCerca: "distancia en metros donde empieza la niebla", nieblaLejos: "distancia en metros donde es total; 0 = sin niebla", nieblaColor: "color de la niebla, 0xRRGGBB", nieblaAuto: "true = color de niebla tomado del horizonte", vientoRumbo: "hacia dónde sopla, en grados desde el norte (−z) hacia el este (+x)", vientoFuerza: "velocidad del viento en m/s", suelo: "textura del suelo; «ninguno» = sin suelo", sueloColor: "tinte del suelo, 0xRRGGBB", sueloEscala: "escala de la textura del suelo, 1 = su tamaño", sueloForma: "plano o disco (solo del archivo: ajustar lo ignora)", sueloRadio: "radio del disco en metros (solo del archivo: ajustar lo ignora)", tono: "mapeado de tonos de la imagen", exposicion: "exposición, 1 = normal", hitos: "true = dibujar los hitos de referencia", rejilla: "true = rejilla sobre el suelo", mapaCorte: "altura en metros a la que el mapa corta el mundo; 0 = sin corte", camaraInicio: "cámara al llegar: tercera o primera persona (solo del archivo: ajustar lo ignora)", camaraMax: "distancia máxima de cámara en metros; 0 = sin tope (solo del archivo: ajustar lo ignora)", llegadaGira: "true = llegar mirando a llegadaGiro (solo del archivo: ajustar lo ignora)", llegadaGiro: "rumbo al llegar, en grados (solo del archivo: ajustar lo ignora)", movAndar: "velocidad al andar en m/s; 0 = la de la casa (solo del archivo: ajustar lo ignora)", movCorrer: "velocidad al correr en m/s; 0 = la de la casa (solo del archivo: ajustar lo ignora)", movFov: "campo de visión en grados; 0 = el de la casa (solo del archivo: ajustar lo ignora)", caminos: "tiras de luz «x1,z1,x2,z2;…» en metros (solo del archivo: ajustar lo ignora)", caminosColor: "color de esas tiras, 0xRRGGBB (solo del archivo: ajustar lo ignora)", ambienteSinHdr: "relleno en gafas y móvil sin luz HDR; 0 = igual que ambiente", agua: "true = hay agua para nadar (solo del archivo: ajustar lo ignora)", aguaNivel: "altura de la superficie del agua en metros (solo del archivo: ajustar lo ignora)", aguaZonas: "zonas de nado «x,z,ancho,largo;…» en metros; vacío = todo el mundo (solo del archivo: ajustar lo ignora)", reactivo: "true = el entorno responde al paso (solo del archivo: ajustar lo ignora)", ambienteRelieve: "volumen de la luz de relleno: la inclina hacia el sol para distinguir caras en sombra; 0 = vertical, como siempre" }), rate: { perSecond: 10, burst: 20 } },
    restaurar: { confirm: "loses the sky, light and ground settings the world has now", describe: "Volver al entorno con el que viene el mundo.", spoken: "restaurar el entorno", fields: {} },
  },
  events: {
    permiso: { describe: "Si puedes cambiar el entorno (llega al entrar y al identificarte).", fields: { construir: { kind: "bool" } }, announce: "silent" },
    cambiado: { describe: "El entorno de la zona ha cambiado.", fields: { preset: { kind: "enum", values: [...PRESETS, "propio"] } }, announce: { text: "El entorno cambia: {preset}", sound: "suave", importance: 0 } },
    rechazado: { describe: "Tu cambio de entorno no se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
    anomalia: { describe: "Cambio de anomalía deliberada en tu posición.", fields: { texto: { kind: "text", maxBytes: 160 } }, announce: { text: "{texto}", sound: "suave", importance: 1 } },
    // Visual laws of the zones you stand in, over the shared environment (visual-zones.ts). Silent like the world's own cycle: a deliberate change is told by `anomalia`.
    visual: { describe: "Luz, reloj solar y escala del suelo de las zonas donde estás, solo para ti. campos: 1 exposición, 2 ambiente, 4 reloj solar, 8 escala del suelo; 0 = vuelves al entorno del mundo.", fields: { campos: { kind: "int", min: 0, max: 15 }, exposicion: CAMPOS.exposicion, ambiente: CAMPOS.ambiente, sueloEscala: CAMPOS.sueloEscala, hora: CAMPOS.hora, solAltura: CAMPOS.solAltura, solRumbo: CAMPOS.solRumbo }, announce: "silent" },
  },
});
