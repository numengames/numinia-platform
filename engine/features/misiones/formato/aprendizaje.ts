// mision@1 `aprendizaje` (optional): what an adventure is for and how its author expects to check it. Notes of the author:
// the format keeps them and nothing else reads them — no score, no verdict, no countdown, nothing on the wire.
import type { Issue } from "../../../packages/core/src/index.ts";
import { campos, en, lista, numero, objeto, texto } from "./comprobaciones.ts";

/** Most UTF-8 bytes of each text. */
export const LIM_APRENDIZAJE = { pregunta: 200, utilidad: 300, experiencia: 300, funcion: 100, evidencia: 300, expectativas: 300, fuente: 200, fuentes: 8, minutos: 999 } as const;
const TEXTOS = ["pregunta", "utilidad", "experiencia", "funcion", "evidencia", "expectativas"] as const;

export type Aprendizaje = {
  /** What we want to find out. */ pregunta?: string;
  /** What it is good for. */ utilidad?: string;
  /** What the player should live through. */ experiencia?: string;
  /** The engine function being validated. */ funcion?: string;
  /** The evidence needed to say it was checked. */ evidencia?: string;
  /** The expected result. */ expectativas?: string;
  /** Cultural, historical or scientific sources. */ fuentes?: string[];
  /** Indicative minutes: never a limit, never a countdown. */ duracion_orientativa_min?: number;
};

export function leerAprendizaje(v: unknown, path: string, is: Issue[]): Aprendizaje {
  const o = objeto(v, path, is);
  if (!o) return {};
  campos(o, [...TEXTOS, "fuentes", "duracion_orientativa_min"], path, is);
  const out: Aprendizaje = {};
  for (const k of TEXTOS) if (o[k] !== undefined) out[k] = texto(o[k], en(path, k), LIM_APRENDIZAJE[k], is);
  if (o.fuentes !== undefined) out.fuentes = lista(o.fuentes, en(path, "fuentes"), 1, LIM_APRENDIZAJE.fuentes, is).map((f, i) => texto(f, en(en(path, "fuentes"), i), LIM_APRENDIZAJE.fuente, is));
  if (o.duracion_orientativa_min !== undefined) {
    const p = en(path, "duracion_orientativa_min"), n = numero(o.duracion_orientativa_min, p, 1, LIM_APRENDIZAJE.minutos, is);
    if (!Number.isInteger(n)) is.push({ path: p, message: `minutos enteros, de 1 a ${LIM_APRENDIZAJE.minutos} (orientativos: no hay cuenta atrás)` });
    out.duracion_orientativa_min = n;
  }
  return out;
}
