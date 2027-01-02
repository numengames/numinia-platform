import { FRASES, fraseDeCable, idiomaDe, type DisparadorFrase } from "./cable-frase.ts";
import { narrarCadena } from "./cable-voz.ts";
import { familiaDe, type ContextoImportancia } from "./importancia.ts";

/** Move the complete receiver, not just the fields currently visible in the editor. */
export function moverPaso<T>(pasos: readonly T[], i: number, direccion: -1 | 1): T[] {
  const copia = pasos.slice(), j = i + direccion;
  if (Number.isInteger(i) && i >= 0 && i < copia.length && j >= 0 && j < copia.length) {
    [copia[i], copia[j]] = [copia[j]!, copia[i]!];
  }
  return copia;
}

/** The editor can diagnose missing destinations only when it has a complete catalogue. */
export function fraseDeCadena(d: DisparadorFrase, idioma = "es", ctx: ContextoImportancia = {}): string {
  if (!Array.isArray(d.receptores) || !d.receptores.length) return fraseDeCable(d, idioma);
  const t = FRASES[idiomaDe(idioma)];
  return narrarCadena(d, t, r => familiaDe(r, ctx) === "roto" ? ` — ${t["familia.fallo"]}` : "");
}
