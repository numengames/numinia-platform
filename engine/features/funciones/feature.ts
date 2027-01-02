// funciones — declaration (f1, decision R-1: every piece of the engine switches on without touching code). The server keeps ONE switch per piece
// of the world — `normas` (the gate of the conditions of entry), `dardos`, `pesca`, `cerradura`, `teletransporte`, `frases` — in the world's `funciones.json` (`numinia-engine/funciones@1`,
// esquema.ts) and tells every page, on arrival and on each change, so a panel can draw them (f3/v3). Whoever may build flips them live, no restart.
// f1 stores and publishes; f2 makes `dardos` and `pesca` obey: their servers refuse every action and close what is running, their pages draw nothing (`encendida`, `verSi`). SW1: `cerradura`, `teletransporte` and `frases` follow the same switch (on by default; their refusals say where to turn them on). Nothing here touches the simulation or the fingerprint.
import { defineFeature, explica } from "../../packages/feature/src/index.ts";

/** The pieces that have a switch, in the order a panel lists them. */
export const FUNCIONES = ["normas", "dardos", "pesca", "canasta", "cerradura", "teletransporte", "frases", "elegir-avatar", "clave", "lucha", "puertas", "botones", "cogibles", "contadores", "movedores", "ancestros", "gestos", "director", "franjas", "llamar", "despertar"] as const;
/** A07-M7: the pieces that used to need a hand-written file; only who directs or rules flips these (features/interruptor.ts). */
export const DE_DIRECCION: readonly Funcion[] = ["clave", "lucha", "puertas", "botones", "cogibles", "contadores", "movedores", "ancestros", "gestos", "director", "franjas", "llamar", "despertar"];
export type Funcion = (typeof FUNCIONES)[number];
/** Switches that are OFF until a world turns them on (every other one is on by default). ELE1: «elegir-avatar», the chooser shown before entering. */
export const APAGADAS_AL_NACER: readonly Funcion[] = ["elegir-avatar"];
/** ELE1: is this OFF-by-default piece on, given its entry in the `funciones` state? No entry means off. Pure. */
export const encendidaSiPedida = (v: { activa?: unknown } | undefined): boolean => v?.activa === true;

export { encendida, verSi } from "../encendida.ts"; // shared: the other pieces read it there

export const funciones = defineFeature({
  id: "funciones",
  entrada: { via: "construir", donde: "Features › Features of this world" },
  encendido: "fija", encendidoMotivo: "it is the list of functions itself",
  version: 1,
  level: "base",
  describe: "Interruptores de funciones del mundo (normas de entrada, dardos, pesca, canasta, cerraduras, ir junto a otros, frases fijas, elegir avatar al entrar): quien puede construir los enciende y apaga en caliente; se guardan en funciones.json y sobreviven al reinicio.",
  state: {
    describe: "Una entrada por función que este mundo tiene («normas», «dardos», «pesca», «canasta», «cerradura», «teletransporte», «frases», «elegir-avatar»): activa (encendida ahora) y fija (true = la fija el entorno del servidor, MOTOR_CONDICIONES_PUERTA o la opción de arranque, y el interruptor no la cambia). «normas» solo está si el mundo tiene condiciones de entrada.",
    fields: {
      activa: { kind: "bool" },
      fija: { kind: "bool" },
    },
  },
  intents: {
    poner: {
      peopleOnly: { field: "funcion", value: "normas", why: "switching the entry rules on or off is only for people" },
      describe: "Encender (activa true) o apagar (false) una función del mundo: normas (la puerta de condiciones de entrada), dardos, pesca, canasta, cerradura, teletransporte, frases, elegir-avatar (esta nace apagada), clave, lucha, puertas, botones, cogibles, contadores, movedores, ancestros, gestos, director, franjas, llamar, despertar. Solo quien tiene permiso de construir (de clave en adelante, solo quien dirige o manda); el servidor escribe funciones.json y avisa a todas las páginas, sin reiniciar. Apagar las normas deja entrar a quien las estaba leyendo; encenderlas solo afecta a quien llegue después (nadie que ya esté dentro sale).",
      spoken: "encender o apagar una función del mundo",
      fields: explica({ funcion: { kind: "enum", values: [...FUNCIONES] }, activa: { kind: "bool" } }, { funcion: "función del mundo que cambias", activa: "true = encender, false = apagar" }),
      rate: { perSecond: 1, burst: 3 },
    },
  },
  events: {
    cambiada: { describe: "Una función del mundo se ha encendido o apagado.", fields: { funcion: { kind: "enum", values: [...FUNCIONES] }, estado: { kind: "enum", values: ["encendida", "apagada"] } }, announce: { text: "La función {funcion} del mundo está {estado}", sound: "suave", importance: 0 } },
    rechazado: { describe: "Tu cambio de una función no se hizo, y por qué.", fields: { motivo: { kind: "text", maxBytes: 160 } }, announce: { text: "{motivo}", sound: "error", importance: 1 } },
  },
});
