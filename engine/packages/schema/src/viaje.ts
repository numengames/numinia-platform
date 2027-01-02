// viaje@1: the world's loading screen as a journey. The world's owner picks a STYLE (a jump through stars that stretch into
// lines, or a turning spiral portal), TWO COLOURS and a short PHRASE; it lives in the world's sheet (`aventura/ficha.json`,
// key `viaje`), so it travels in the world's zip with no extra file kind. Without it every world plays the jump in the house
// colours. Pure: no DOM, no I/O, never throws — a wrong value comes back as an issue that says where and how to fix it.
//
//   "viaje": { "estilo": "portal", "colores": ["#efa517", "#a6dad5"], "frase": "Entrando en la torre" }
//
// Every key is optional; a missing one reads the default. The phrase is plain text (it is written with textContent, never as
// HTML) of at most 40 characters; empty = the world's own name.
import type { Issue, Result } from "../../core/src/index.ts";
import { quisisteDecir } from "../../core/src/index.ts";

export const VIAJE_ESTILOS = ["salto", "portal"] as const;
export type EstiloViaje = (typeof VIAJE_ESTILOS)[number];
export const VIAJE_FRASE_MAX = 40;
/** The house colours: amber and turquoise. */
export const VIAJE_COLORES: readonly [string, string] = ["#efa517", "#a6dad5"];
const COLOR = /^#[0-9a-fA-F]{6}$/;
const CLAVES = ["estilo", "colores", "frase"] as const;

export type Viaje = { estilo: EstiloViaje; colores: [string, string]; frase: string };
/** What a world that says nothing gets: the jump, in the house colours, saying the world's name (empty phrase). */
export const VIAJE_DEFECTO: Viaje = { estilo: "salto", colores: [VIAJE_COLORES[0], VIAJE_COLORES[1]], frase: "" };

/** Check a `viaje` object (undefined = none given → the default). Complete value with defaults filled in, or issues with paths. */
export function validarViaje(o: unknown, donde = "viaje"): Result<Viaje> {
  if (o === undefined || o === null) return { ok: true, value: { ...VIAJE_DEFECTO, colores: [...VIAJE_DEFECTO.colores] } };
  const issues: Issue[] = [], bad = (path: string, message: string) => issues.push({ path: `${donde}${path}`, message });
  if (typeof o !== "object" || Array.isArray(o)) return { ok: false, issues: [{ path: donde, message: `an object {estilo?, colores?, frase?}; found ${Array.isArray(o) ? "a list" : typeof o}` }] };
  const v = o as Record<string, unknown>;
  for (const k of Object.keys(v)) if (!(CLAVES as readonly string[]).includes(k)) bad(`.${k}`, `unknown key; the keys are ${CLAVES.join(", ")}${quisisteDecir(k, CLAVES, true)}`);
  let estilo: EstiloViaje = VIAJE_DEFECTO.estilo;
  if (v.estilo !== undefined) {
    if (typeof v.estilo === "string" && (VIAJE_ESTILOS as readonly string[]).includes(v.estilo)) estilo = v.estilo as EstiloViaje;
    else bad(".estilo", `one of ${VIAJE_ESTILOS.map((e) => `"${e}"`).join(", ")}${quisisteDecir(v.estilo, VIAJE_ESTILOS, true)}`);
  }
  const colores: [string, string] = [VIAJE_COLORES[0], VIAJE_COLORES[1]];
  if (v.colores !== undefined) {
    if (!Array.isArray(v.colores) || v.colores.length !== 2) bad(".colores", `a list of two colours written #rrggbb, e.g. ["${VIAJE_COLORES[0]}", "${VIAJE_COLORES[1]}"]`);
    else v.colores.forEach((c, i) => { if (typeof c === "string" && COLOR.test(c)) colores[i] = c.toLowerCase(); else bad(`.colores[${i}]`, `a colour written #rrggbb (six hex digits), e.g. "${VIAJE_COLORES[i]}"`); });
  }
  let frase = "";
  if (v.frase !== undefined) {
    if (typeof v.frase !== "string" || [...v.frase].length > VIAJE_FRASE_MAX || /[<>\u0000-\u001f]/.test(v.frase)) bad(".frase", `text of at most ${VIAJE_FRASE_MAX} characters, without < > or line breaks (empty = the world's name)`);
    else frase = v.frase.trim();
  }
  return issues.length ? { ok: false, issues } : { ok: true, value: { estilo, colores, frase } };
}

/** What the settings form sends: «estilo,#c1,#c2,frase» (the phrase may hold commas); empty = remove the choice (null). The values are checked later, by validarViaje, when the sheet is written. */
export function viajeDeTexto(t: string): { estilo: string; colores: [string, string]; frase: string } | null {
  if (!t) return null;
  const [estilo, c1, c2, ...f] = t.split(",");
  return { estilo, colores: [c1 ?? "", c2 ?? ""], frase: f.join(",") };
}

/** The setting the way the page's first paint carries it: «estilo,#c1,#c2». */
export const viajeATexto = (v: Viaje): string => `${v.estilo},${v.colores[0]},${v.colores[1]}`;

/**
 * The choice a world's sheet makes, or null when it makes none (or a wrong one: the screen then plays the default, never fails).
 * `ficha` is the parsed `ficha.json`; only its `viaje` key is read.
 */
export function viajeDeFicha(ficha: unknown): Viaje | null {
  if (!ficha || typeof ficha !== "object") return null;
  const crudo = (ficha as Record<string, unknown>).viaje;
  if (crudo === undefined) return null;
  const r = validarViaje(crudo);
  return r.ok ? r.value : null;
}
