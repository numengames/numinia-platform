// What the server says to a client, in the world's language (ficha.json `idioma`). The source text stays Spanish where it is written
// (an `es` world reads exactly that); any other world reads the English of textos-en.ts, matched when the text LEAVES the server
// (chat notices, HTTP answers, close reasons). Codes, field names and internal comparisons never see the translation.
// test/textos-servidor.test.ts fails for a Spanish text of the covered files that has no entry in the table.
import { TEXTOS_EN } from "./textos-en.ts";

export type Voz = (texto: string) => string;

const HUECO = /\{(\d+)\}/g, HUECO_EN = /\{(\+?)(\d+)\}/g;
const escapar = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Templates with holes, the one with the most fixed words first: the specific one wins over the loose one.
const PLANTILLAS = Object.entries(TEXTOS_EN).filter(([es]) => /\{\d+\}/.test(es))
  .sort(([a], [b]) => b.replace(HUECO, "").length - a.replace(HUECO, "").length)
  .map(([es, en]) => ({ re: new RegExp(`^${es.split(/\{\d+\}/).map(escapar).join("([\\s\\S]*?)")}$`), huecos: [...es.matchAll(HUECO)].map((m) => m[1]!), en }));

function entera(s: string): string | null {
  if (Object.hasOwn(TEXTOS_EN, s)) return TEXTOS_EN[s]!;
  for (const p of PLANTILLAS) {
    const m = p.re.exec(s);
    if (m) return p.en.replace(HUECO_EN, (_, servidor: string, n: string) => { const c = m[p.huecos.indexOf(n) + 1] ?? ""; return servidor ? parte(c) : c; });
  }
  return null;
}
/** What fills a {+n} hole: another of the server's texts, or a list of them («a, b», «path: a; path: b»). */
function parte(c: string): string {
  if (!c) return c;
  const t = entera(c);
  if (t !== null) return t;
  for (const sep of ["; ", ", "]) if (c.includes(sep)) return c.split(sep).map(parte).join(sep);
  const m = /^([\w.[\]-]+: )([\s\S]+)$/.exec(c);
  return m ? m[1]! + parte(m[2]!) : c;
}

export const enIngles: Voz = (s) => entera(s) ?? s;
export const vozDe = (idioma: string): Voz => (idioma === "es" ? (s) => s : enIngles);

const CAMPOS = ["error", "texto", "mensaje", "message", "motivo", "aviso"];
// The server's own doors: their successful answers speak too. Any other success is the world's content (a script, a list, a page).
const PUERTAS = /^\/(agentes|habitantes|funciones|mundo|espejo\/embed)(\/|$)/;

/** A JSON answer with the server's words in the world's language. Only refusals (any route) and the answers of the server's own
 *  doors that say how it went ({ ok }) are read, and only their top-level words and the messages of their list of problems:
 *  whatever is nested is the world's. Everything else, and what is not JSON, goes as it is, byte for byte. */
export function jsonEnVoz(cuerpo: string, voz: Voz, estado = 400, ruta = ""): string {
  if (estado < 400 && !PUERTAS.test(ruta)) return cuerpo;
  if (!cuerpo.startsWith("{")) return cuerpo;
  let cambia = false, datos: Record<string, unknown>;
  try { datos = JSON.parse(cuerpo) as Record<string, unknown>; } catch { return cuerpo; }
  if (estado < 400 && typeof datos.ok !== "boolean") return cuerpo;
  const decir = (o: Record<string, unknown>, k: string): void => {
    const v = o[k];
    if (typeof v !== "string") return;
    const t = voz(v);
    cambia ||= t !== v;
    o[k] = t;
  };
  for (const k of CAMPOS) decir(datos, k);
  for (const lista of [datos.issues, datos.problemas]) if (Array.isArray(lista)) for (const p of lista) if (p && typeof p === "object") decir(p as Record<string, unknown>, "message");
  return cambia ? JSON.stringify(datos) : cuerpo;
}
