// funciones: the refusals a person reads, in Spanish (omitted language) and English (the fallback for any other).
// The language is the WORLD's (`idioma` of its ficha.json). `{x}` is filled from `vars` in one pass. Pure; never throws.
import { NO_PUEDE } from "../interruptor.ts";
const TEXTOS = {
  no_puede: { es: NO_PUEDE, en: "Switching a piece of the world on or off is up to whoever directs here (the «manage rituals» permission) or rules the world." },
  normas_personas: { es: "Las normas de entrada solo las enciende o apaga una persona: una IA no puede, aunque se lo pidan.", en: "Only a person can switch the conditions of entry on or off; an AI cannot, even if asked." },
  no_construir: { es: "No puedes encender ni apagar las funciones del mundo: es cosa de quien tiene permiso de construir en este mundo.", en: "You cannot switch the world's functions on or off: that is up to whoever may build in this world." },
  arrancando: { es: "El mundo está arrancando; vuelve a probar en un momento.", en: "The world is starting up; try again in a moment." },
  desconocida: { es: "No conozco la función «{nombre}»: las hay {hay}.", en: "I do not know the function «{nombre}»: there are {hay}." },
  sin_normas: { es: "Este mundo no tiene condiciones de entrada: no hay normas que encender o apagar.", en: "This world has no conditions of entry: there is nothing to switch on or off." },
  ausente: { es: "Este mundo no tiene {que}.", en: "This world does not have {que}." },
  fija: { es: "Las normas de entrada las fija el servidor (MOTOR_CONDICIONES_PUERTA o su opción de arranque): el interruptor no las cambia.", en: "The server fixes the conditions of entry (MOTOR_CONDICIONES_PUERTA or its start option): the switch does not change them." },
  no_objeto: { es: "{fichero} no es un objeto JSON: arréglalo a mano antes de usar el interruptor.", en: "{fichero} is not a JSON object: fix it by hand before using the switch." },
  con_errores: { es: "{fichero} tiene errores ({path}): arréglalo a mano; el interruptor no lo toca.", en: "{fichero} has errors ({path}): fix it by hand; the switch leaves it alone." },
  no_guardado: { es: "No he podido guardar {fichero} ({codigo}; más en el registro del servidor): la función no cambia.", en: "I could not save {fichero} ({codigo}; more in the server log): the function does not change." },
  nombre_normas: { es: "las normas de entrada", en: "conditions of entry" },
  nombre_dardos: { es: "los dardos", en: "darts" },
  nombre_pesca: { es: "la pesca", en: "fishing" },
  nombre_canasta: { es: "la canasta", en: "a basketball hoop" },
  nombre_cerradura: { es: "las cerraduras", en: "locks" },
  nombre_teletransporte: { es: "el ir junto a otros", en: "going to others" },
  nombre_frases: { es: "las frases fijas", en: "fixed phrases" },
  nombre_elegir_avatar: { es: "elegir avatar al entrar", en: "choosing an avatar on entry" },
  nombre_clave: { es: "las preguntas con respuesta escrita", en: "questions with a written answer" },
  nombre_lucha: { es: "la lucha y las criaturas", en: "fighting and creatures" },
  nombre_puertas: { es: "las puertas", en: "doors" },
  nombre_botones: { es: "los botones", en: "buttons" },
  nombre_cogibles: { es: "las cosas que se cogen", en: "things to pick up" },
  nombre_contadores: { es: "los contadores", en: "counters" },
  nombre_movedores: { es: "las cosas que se mueven", en: "moving things" },
  nombre_ancestros: { es: "el Salón de los Ancestros", en: "the Hall of the Ancestors" },
  nombre_gestos: { es: "los gestos", en: "gestures" },
  nombre_director: { es: "el Director de juego", en: "the game director" },
  nombre_franjas: { es: "las franjas del día", en: "times of day" },
  nombre_llamar: { es: "el llamar a una IA", en: "calling an AI" },
  nombre_despertar: { es: "los puntos que despiertan", en: "waking points" },
} as const;
export function textoFunciones(idioma: string | undefined, clave: keyof typeof TEXTOS, vars: Readonly<Record<string, string | number>> = {}): string {
  const t = TEXTOS[clave][idioma === undefined || idioma === "es" ? "es" : "en"];
  return t.replace(/\{(\w+)\}/g, (marca, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : marca));
}
