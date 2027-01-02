// The refusals of the base space in the world's language (`rechazado.motivo`: 160 bytes at most). Spanish worlds read `es`, any other `en`.
const TEXTOS = {
  es: {
    ajeno: "El espacio base es del mundo: para encenderlo o apagarlo, una IA necesita permiso del dueño del mundo (/ia-ajeno sí).",
    errores: "espacio-base.json tiene errores ({ruta}): arréglalo a mano; el interruptor no lo toca.",
    mueve: "Ese cambio del suelo movería cosas de otro: no se hace. Pide al dueño del mundo /ia-ajeno sí.",
    no_guarda: "No he podido guardar espacio-base.json ({codigo}; más en el registro del servidor): el espacio base no cambia.",
    cerrado: "No puedes encender ni apagar el espacio base: es cosa de quien tiene permiso de construir en este mundo.",
    no_objeto: "espacio-base.json no es un objeto JSON: arréglalo a mano antes de usar el interruptor.",
    cerrado_semilla: "No puedes cambiar la semilla del espacio base: es cosa de quien tiene permiso de construir en este mundo.",
    semilla: "La semilla es un número entero entre 0 y 2147483647.",
    no_objeto_panel: "espacio-base.json no es un objeto JSON: arréglalo a mano antes de usar el panel.",
    cerrado_restaurar: "No puedes restaurar el mundo: es cosa de quien tiene permiso de construir en este mundo.",
  },
  en: {
    ajeno: "The base space belongs to the world: to switch it on or off, an AI needs the world owner's yes (/ia-ajeno sí).",
    errores: "espacio-base.json has errors ({ruta}): fix it by hand; the switch leaves it alone.",
    mueve: "That ground change would move other people's things: not done. Ask the world's owner for /ia-ajeno sí.",
    no_guarda: "I could not save espacio-base.json ({codigo}; see the server log): the base space does not change.",
    cerrado: "You cannot switch the base space: that takes building permission in this world.",
    no_objeto: "espacio-base.json is not a JSON object: fix it by hand before using the switch.",
    cerrado_semilla: "You cannot change the base space's seed: that takes building permission in this world.",
    semilla: "The seed is a whole number between 0 and 2147483647.",
    no_objeto_panel: "espacio-base.json is not a JSON object: fix it by hand before using the panel.",
    cerrado_restaurar: "You cannot restore the world: that takes building permission in this world.",
  },
};
export function textoEspacio(idioma: string, clave: keyof typeof TEXTOS.es, vars: Readonly<Record<string, string | number>> = {}): string {
  return TEXTOS[idioma === "es" ? "es" : "en"][clave].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
