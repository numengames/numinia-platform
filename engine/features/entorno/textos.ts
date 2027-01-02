// The refusals of the environment in the world's language (`rechazado.motivo`: 160 bytes at most). Spanish worlds read `es`, any other `en`.
const TEXTOS = {
  es: {
    ajeno: "El entorno es del mundo: para cambiarlo, una IA necesita permiso del dueño del mundo (/ia-ajeno sí).",
    cerrado: "No puedes cambiar el entorno: el mundo está cerrado a construir (lo abre quien lo administra) y no diriges aquí.",
    no_hay: "No hay ningún entorno «{nombre}».",
    preset_error: "El preset «{nombre}» tiene un error: {ruta}: {motivo}",
  },
  en: {
    ajeno: "The environment belongs to the world: to change it, an AI needs the world owner's yes (/ia-ajeno sí).",
    cerrado: "You cannot change the environment: the world is closed to building (whoever runs it opens it) and you do not direct here.",
    no_hay: "There is no environment «{nombre}».",
    preset_error: "The preset «{nombre}» has an error at {ruta}.",
  },
};
export function textoEntorno(idioma: string, clave: keyof typeof TEXTOS.es, vars: Readonly<Record<string, string | number>> = {}): string {
  return TEXTOS[idioma === "es" ? "es" : "en"][clave].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
