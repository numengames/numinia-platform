// canasta — declaration (wave mode). A basketball arcade machine is a thing of the world: a hoop,
// a backboard and a ball return ramp. You stand at the throwing line, start a wave (`jugar`, 60 s) and
// shoot balls (`lanzar`). Each shot carries what the PLAYER chose — where they aimed (x, y in world
// coordinates, simplified to a direction) and how hard they threw (fuerza, 0-1) — and the SERVER
// decides if the ball goes through the hoop and how (clean +3, rim/backboard +2). No double scoring:
// once the ball crosses the hoop plane downward inside the rim, it is marked and cannot score again.
// Same verbs on a flat screen, a phone and AR (the hoop on your real wall).
// Recipe: docs/extender/canasta.md.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";
import { intentColocar, eventoColocado, eventoPermiso } from "../colocar.ts"; // colocar: choose where the hoop goes (shared with darts and fishing)

/** Who gets a hoop in the shared state, from afar (m): a landmark. */
export const ALCANCE_M = 120;
/** Who sees a ball go through besides the thrower (m). */
export const CERCA_M = 40;
/** How long a wave lasts (s). */
export const OLEADA_S = 60;
/** Points for a clean shot (ball enters without touching rim or backboard). */
export const LIMPIA = 3;
/** Points for a shot that touched the rim or backboard before entering. */
export const REBOTE = 2;
/** A wave nobody shoots in for this long (s) closes by itself. */
export const TURNO_INACTIVO_S = 60;
/** The throw that flies straight to where you aimed (0-1). Weaker drops, harder climbs a little. */
export const FUERZA_IDEAL = 0.65;
/** How the ball was thrown (the `via` of `lanzar`). */
export const VIAS = ["raton", "teclado", "tactil", "vr", "ar"] as const;
export type Via = (typeof VIAS)[number];
/** The half-width of the straight-throw window around FUERZA_IDEAL (strength, 0-1) PER WAY OF THROWING. */
export const ZONA_FUERZA: Readonly<Record<Via, number>> = { raton: 0.06, teclado: 0.06, tactil: 0.08, vr: 0.08, ar: 0.08 };
/** The window of a `via`; an unknown or missing one is the mouse's. */
export const zonaDe = (via: unknown): number => ZONA_FUERZA[(VIAS as readonly unknown[]).includes(via) ? (via as Via) : "raton"];
/** How far a strength is from the ideal one, to 6 decimals. Pure. */
export const desvioFuerza = (fuerza: number): number => Math.round((Math.max(0, Math.min(1, fuerza)) - FUERZA_IDEAL) * 1e6) / 1e6;

/** How often `lanzar` is admitted. */
const RITMO_TIRO = { perSecond: 4, burst: 6 } as const;
/** The most throws one wave holds: the burst plus the paced rate for as long as it lasts. */
export const TIROS_MAX = RITMO_TIRO.burst + RITMO_TIRO.perSecond * OLEADA_S;
/** Where a person's lifetime totals stop counting. */
export const TIROS_TOTAL_MAX = 1000000, PUNTOS_TOTAL_MAX = 60000000;

const ID = { kind: "text", maxBytes: 16 } as const;
const X = { kind: "fixed", min: -2000, max: 2000, step: 0.01 } as const;
const Y = { kind: "fixed", min: -100, max: 500, step: 0.01, default: 0 } as const;
const QUIEN = { kind: "int", min: 0, max: 65535 } as const;
const PUNTOS = { kind: "int", min: 0, max: TIROS_MAX * LIMPIA } as const;
const NUMERO = { kind: "int", min: 1, max: TIROS_MAX } as const;
const TIEMPO = { kind: "fixed", min: 0, max: 120, step: 0.1 } as const;

export const canasta = defineFeature({
  id: "canasta",
  entrada: { via: "interruptor", donde: "Features › Hoops" },
  encendido: "funciones",
  version: 1,
  level: "base",
  describe: "Jugar a la canasta arcade en una máquina del mundo: una oleada dura 60 s; en cada tiro eliges adónde apuntas y con qué fuerza lanzas, y el servidor decide si entra (limpia +3 sin tocar nada, rebote +2 si toca aro o tablero). Sin doble puntuación: la bola solo cuenta una vez. Igual en el PC (teclado o botón), el móvil (botón) y AR (el aro en tu pared).",
  store: { describe: "Por invitado (`c:<id>`): tiros, puntos totales, mejor oleada y récord personal. Nunca va a las páginas; a su dueño le llega como evento `marcador`.", personas: ["c:<id>"] },
  state: {
    describe: "Una canasta por clave: nombre, dónde (x, z; y = altura del suelo, m), a qué distancia se tira (radio, m), hacia dónde mira su cara (rumbo, grados: 0 = mira a +z, 90 = a +x), si alguien tira ahí ahora (ocupado), si se puede entrar desde lejos (remoto: una canasta `remoto` la ve todo el mundo).",
    fields: {
      nombre: { kind: "text", maxBytes: 60 }, x: X, y: Y, z: X,
      radio: { kind: "fixed", min: 1, max: 16, step: 0.1, default: 3.5 },
      rumbo: { kind: "fixed", min: -180, max: 180, step: 0.1, default: 0 },
      ocupado: { kind: "bool", default: false },
      remoto: { kind: "bool", default: false },
    },
    card: { role: "lugar", name: "{nombre}", description: "Canasta arcade", at: ["x", "z"], actions: ["jugar"], interact: { intent: "jugar", prompt: "jugar a la canasta", radius: "radio", key: "sitio" } },
    radius: ALCANCE_M,
  },
  intents: {
    jugar: {
      describe: "Empezar una oleada de 60 s en la canasta que tienes al lado (su radio). Mientras tiras, la canasta es tuya. `desde: \"pared\"` (solo en canastas `remoto`) te deja jugar desde una pared real lejos de la canasta (AR) y `desde: \"lejos\"` desde una pantalla lejos de la canasta.",
      spoken: "jugar a la canasta",
      fields: explica({ sitio: ID, desde: { kind: "enum", values: ["sitio", "pared", "lejos"], default: "sitio" } }, { sitio: "id de la canasta (su clave en el estado)", desde: "desde dónde tiras: sitio, pared (AR) o lejos; las dos últimas solo en canastas remoto" }),
      rate: { perSecond: 2, burst: 4 },
    },
    lanzar: {
      describe: "Lanzar una bola: fuerza 0-1 (0,65 va recto dentro de una zona estrecha; fuera de ella, menos cae y más sube); giro = desviación lateral (-0,5 a 0,5). `via` (raton, teclado, tactil, vr, ar; si falta, raton) dice cómo lanzaste y fija el ancho de esa zona. El servidor decide si entra.",
      spoken: "lanzar una bola",
      fields: explica({
        sitio: ID,
        fuerza: { kind: "fixed", min: 0, max: 1, step: 0.001 },
        giro: { kind: "fixed", min: -0.5, max: 0.5, step: 0.001, default: 0 },
        via: { kind: "enum", values: VIAS, default: "raton" },
      }, { sitio: "id de la canasta (su clave en el estado)", fuerza: "fuerza de 0 a 1; 0,65 va recto", giro: "desviación lateral de -0,5 (izquierda) a 0,5 (derecha); 0 = al centro", via: "cómo lanzaste: raton, teclado, tactil, vr o ar" }),
      rate: RITMO_TIRO,
    },
    salir: {
      describe: "Dejar la oleada donde esté: lo lanzado cuenta, la canasta queda libre.",
      spoken: "dejar la canasta",
      fields: {},
      rate: { perSecond: 2, burst: 4 },
    },
    colocar: intentColocar("la canasta", "colocar la canasta"),
  },
  events: {
    colocado: eventoColocado,
    permiso: eventoPermiso,
    oleada: {
      describe: "Empieza tu oleada en esta canasta: tienes 60 s. Solo a ti.",
      fields: { sitio: ID, tiempo: TIEMPO },
      announce: { text: "Oleada de 60 segundos. Coge una bola y lanza.", sound: "suave", importance: 1 },
    },
    tiro: {
      describe: "Una bola se lanzó: de quién, en qué canasta, cuál de la oleada, si entró (canasta), si fue limpia o tocó algo (limpia), puntos de este tiro, lo que lleva la oleada y una frase. sx y sz (m) son el sitio de la canasta en el mundo; dx y dy (m), dónde cayó respecto al centro del aro (a la derecha y hacia el tablero). A ti y a quien esté cerca (CERCA_M).",
      fields: {
        quien: QUIEN, sitio: ID, numero: NUMERO,
        canasta: { kind: "bool", default: false },
        limpia: { kind: "bool", default: false },
        puntos: { kind: "int", min: 0, max: 3 },
        oleada: PUNTOS,
        texto: { kind: "text", maxBytes: 60 },
        sx: X, sz: X,
        dx: { kind: "fixed", min: -5, max: 5, step: 0.001, default: 0 }, dy: { kind: "fixed", min: -5, max: 5, step: 0.001, default: 0 },
      },
      announce: { text: "{texto}", sound: "suave", importance: 1, who: "quien" },
    },
    fin: {
      describe: "Una oleada terminó (60 s, `salir`, alejarse, desconectar o un minuto sin tirar): de quién, cuántos tiros y cuántos puntos. A ti y a quien esté cerca.",
      fields: { quien: QUIEN, sitio: ID, tiros: { kind: "int", min: 0, max: TIROS_MAX }, puntos: PUNTOS, record: { kind: "bool", default: false }, texto: { kind: "text", maxBytes: 80 } },
      announce: { text: "{texto}", sound: "suave", importance: 2, who: "quien" },
    },
    tiempo: {
      describe: "El tiempo que queda de la oleada en curso (cada 10 s y en los últimos 10). Solo a ti.",
      fields: { sitio: ID, segundos: { kind: "int", min: 0, max: 60 } },
      announce: "silent",
    },
    marcador: {
      describe: "Tu marcador (al identificarte y tras cada `fin`): tiros, puntos totales, mejor oleada y récord personal. Solo a ti.",
      fields: {
        tiros: { kind: "int", min: 0, max: TIROS_TOTAL_MAX },
        puntos: { kind: "int", min: 0, max: PUNTOS_TOTAL_MAX },
        mejorOleada: PUNTOS,
        record: PUNTOS,
      },
      announce: "silent",
    },
    rechazado: {
      describe: "Lo que pediste no se hizo, y por qué.",
      fields: { motivo: { kind: "text", maxBytes: 160 } },
      announce: { text: "{motivo}", sound: "error", importance: 1 },
    },
  },
});
