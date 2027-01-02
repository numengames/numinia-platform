// ficha-mundo: the refusals a person reads, in Spanish (omitted language) and English (the fallback for any other).
// The language is the WORLD's (`idioma` of its ficha.json). `{x}` is filled from `vars` in one pass. Pure; never throws.
const TEXTOS = {
  no_puede: { es: "Cambiar los ajustes del mundo (título, imagen, avatar, límite de personas) es cosa de quien manda en él: el administrador o el dueño.", en: "Changing the world's settings (title, picture, avatar, people limit) is up to whoever rules it: the administrator or the owner." },
  sin_guardado: { es: "Este servidor no guarda los ajustes del mundo.", en: "This server does not keep the world's settings." },
} as const;
export function textoFicha(idioma: string | undefined, clave: keyof typeof TEXTOS, vars: Readonly<Record<string, string | number>> = {}): string {
  const t = TEXTOS[clave][idioma === undefined || idioma === "es" ? "es" : "en"];
  return t.replace(/\{(\w+)\}/g, (marca, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : marca));
}
