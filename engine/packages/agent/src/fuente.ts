// A07-M8B: the bridge speaks the world's language: English source; a Node entry loads the Spanish (castellano.ts).
let tabla: Record<string, string> = {}, idioma = "en", fijo: string | null = null;
export const ponerTabla = (t: Record<string, string>): void => { tabla = t; };
export const ponerIdioma = (i?: string): void => { idioma = i || idioma; };
export const fijarIdioma = (i: string | null): void => { fijo = i; };
const es = () => (fijo ?? idioma) === "es";
export const tr = (s: string): string => (es() && tabla[s]) || s;
export function T(q: TemplateStringsArray | string, ...v: unknown[]): string {
  if (typeof q === "string") return tr(q);
  return tr(q.reduce((a, x, i) => `${a}{${i - 1}}${x}`)).replace(/\{(\d+)\}/g, (m, i) => (+i < v.length ? String(v[+i]) : m));
}
export const frases = (s: string): string => (es() ? Object.keys(tabla).reduce((r, en) => (en.length > 30 ? r.replaceAll(en, () => tabla[en]!) : r), s) : s);
/** Only words are translated: the machine values of a JSON Schema (type, enum, required), unless a property has that name, and the tool names stay. */
export const enIdioma = <V>(v: V): V => (typeof v === "string" ? tr(v) : Array.isArray(v) ? v.map(enIdioma)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^(type|enum|required|name)$/.test(k) && !(x as { type?: 1 }).type ? x : enIdioma(x)])) : v) as V;
