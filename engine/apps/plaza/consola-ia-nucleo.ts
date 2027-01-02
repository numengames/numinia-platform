// consola-ia-nucleo (consola-ia story 1): the pure part of the console that shows while you are inside an AI's bubble — which bubbles you are
// in, the last turns of the talk, the light and the model line. No DOM: consola-ia.ts draws what this says. It lives in the console's own chunk
// (main.ts imports it only when you enter the first bubble).
import type { IAPublica } from "../../features/ia/feature.ts";
import { ojosFicha } from "./gente-ia.ts";
import { en } from "./consola-ia-en.ts";
import { es, type TextosConsola } from "./consola-ia-es.ts";

export const IDIOMAS: Readonly<Record<string, TextosConsola>> = { en, es };
export const textos = (idioma?: string): TextosConsola => {
  const base = (idioma ?? "es").toLowerCase().split("-")[0]!;
  return Object.hasOwn(IDIOMAS, base) ? IDIOMAS[base]! : es;
};

/** The last turns the strip keeps: your words and the AI's. */
export const VUELTAS_MAX = 3;
export type Vuelta = { de: "tu" | "ia"; texto: string };
/** Bytes a turn keeps (the caller's 190 and a chat line's 200, a little more): a line is a line, the strip cuts it with an ellipsis in CSS. */
export const VUELTA_BYTES = 240;

export type Luz = "hablando" | "dormida" | "pensando" | "atenta" | "callada";
/** What its brain does now: talking (its voice is sounding here, live or said again), asleep, thinking (a call reached it, no answer yet), listening (used its listening tools < 90 s ago) or none of them. */
export function luzDe(ia: Pick<IAPublica, "estado" | "pensando" | "atenta"> | null | undefined, hablando = false): Luz {
  if (hablando) return "hablando";
  if (!ia) return "callada";
  if (ia.estado === "dormida") return "dormida";
  if (ia.pensando === true) return "pensando";
  return ia.atenta ? "atenta" : "callada";
}
const LUZ_TEXTO: Readonly<Record<Luz, "luzHablando" | "luzDormida" | "luzPensando" | "luzAtenta" | "luzCallada">> = { hablando: "luzHablando", dormida: "luzDormida", pensando: "luzPensando", atenta: "luzAtenta", callada: "luzCallada" };
export const luzTexto = (l: Luz, idioma?: string): string => textos(idioma)[LUZ_TEXTO[l]];

/** The model line: the name its bridge declared («claude-sonnet-5»), else the size class the card has always said («Modelo grande»); nothing when the world knows neither. */
export function lineaModelo(ia: Pick<IAPublica, "tamano" | "modelo"> | null | undefined, idioma?: string): { texto: string; declarado: boolean } {
  if (!ia) return { texto: "", declarado: false };
  if (ia.modelo) return { texto: ia.modelo, declarado: true };
  const o = ojosFicha(ia, idioma);
  return { texto: ia.tamano === "desconocido" ? "" : o.nombre, declarado: false };
}

const bytes = (s: string): number => new TextEncoder().encode(s).length;
/** One clean line, cut to VUELTA_BYTES at a whole character. */
export function limpiarVuelta(crudo: unknown): string {
  const t = String(crudo ?? "").toWellFormed().replace(/[\p{C}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim();
  if (bytes(t) <= VUELTA_BYTES) return t;
  let out = "", n = 0;
  for (const c of t) { const b = bytes(c); if (n + b > VUELTA_BYTES) break; out += c; n += b; }
  return out.trim();
}

type Dentro = { ia: number; nombre: string; vueltas: Vuelta[]; cerrada: boolean };
export type EstadoConsola = { ia: number; nombre: string; vueltas: readonly Vuelta[] };

/** The console's state: the bubbles you are in (the one you entered last is the one shown), each with its own turns. Leaving a bubble forgets its turns. */
export function crearConsola() {
  const dentro = new Map<number, Dentro>(); // insertion order = order of entering
  const oyentes = new Set<() => void>();
  const avisar = (): void => { for (const f of [...oyentes]) { try { f(); } catch { /* a listener never breaks the others */ } } };
  const api = {
    /** `entras`: you are inside this AI's bubble now (entering again shows a closed console again). */
    entra(ia: number, nombre: string): void { dentro.delete(ia); dentro.set(ia, { ia, nombre: nombre.trim(), vueltas: [], cerrada: false }); avisar(); },
    /** `sales`, or the AI left the world. */
    sale(ia: number): void { if (dentro.delete(ia)) avisar(); },
    /** One turn of the talk with this AI; ignored when you are not inside its bubble. */
    vuelta(ia: number, de: Vuelta["de"], texto: unknown): void {
      const d = dentro.get(ia), t = limpiarVuelta(texto);
      if (!d || !t) return;
      d.vueltas.push({ de, texto: t });
      while (d.vueltas.length > VUELTAS_MAX) d.vueltas.shift();
      avisar();
    },
    /** «Cerrar»: hide it until you enter that bubble again. */
    cerrar(ia: number): void { const d = dentro.get(ia); if (d && !d.cerrada) { d.cerrada = true; avisar(); } },
    /** The console to show: the last bubble you entered that is still open (a closed one lets the one before it show), or null. */
    actual(): EstadoConsola | null {
      let r: Dentro | null = null;
      for (const d of dentro.values()) if (!d.cerrada) r = d;
      return r && { ia: r.ia, nombre: r.nombre, vueltas: r.vueltas.map((v) => ({ ...v })) };
    },
    /** The bubbles you are inside now (for tests and the page's probe). */
    lista: (): number[] => [...dentro.keys()],
    alCambiar(f: () => void): () => void { oyentes.add(f); return () => oyentes.delete(f); },
  };
  return api;
}
