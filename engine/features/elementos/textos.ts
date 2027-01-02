// The refusals of elements in the world's language (`rechazado.motivo`: 160 bytes at most). Spanish worlds read `es`, any other `en`.
const TEXTOS = {
  es: {
    ajeno_uno: "Ese elemento es de otro: una IA no lo cambia sin permiso del dueño del mundo (/ia-ajeno sí).",
    ajeno_todo: "Vaciar se lleva también lo ajeno: una IA necesita permiso del dueño del mundo (/ia-ajeno sí).",
    cerrado: "No puedes poner elementos: el mundo está cerrado a construir (lo abre quien lo administra).",
    lleno: "Esta zona ya tiene {max} elementos: quita alguno antes.",
    esquema: "Ese elemento no cabe en el esquema (mira los rangos en el catálogo).",
    no_hay: "No hay ningún elemento «{id}».",
    estanque_ya: "El estanque heredado ya está puesto.",
    sin_estanque: "La naturaleza de este mundo no tiene estanque que heredar.",
  },
  en: {
    ajeno_uno: "An AI cannot change what is not its own here: the world's owner allows it with /ia-ajeno sí.",
    ajeno_todo: "Emptying also takes what is not yours: an AI needs the world owner's yes (/ia-ajeno sí).",
    cerrado: "You cannot place elements: the world is closed to building (whoever runs it opens it).",
    lleno: "This zone already has {max} elements: remove one first.",
    esquema: "That element does not fit the schema (see the ranges in the catalogue).",
    no_hay: "There is no element «{id}».",
    estanque_ya: "The inherited pond is already there.",
    sin_estanque: "This world's nature has no pond to inherit.",
  },
};
export function textoElementos(idioma: string, clave: keyof typeof TEXTOS.es, vars: Readonly<Record<string, string | number>> = {}): string {
  return TEXTOS[idioma === "es" ? "es" : "en"][clave].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
