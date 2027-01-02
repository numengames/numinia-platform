// voz-ia — what the page decides about a line, pure (no DOM, no clock, no speech engine): tested alone (test/voz-ia.test.ts).
import { ALCANCE_M, PLENO_M, SUELO_VOLUMEN, TEXTO_VOZ_MAX } from "./feature.ts";
import { recorta, sinInvisibles } from "../../packages/feature/src/plano.ts";

/** The line as a voice should read it: no markup, links as their label, bare addresses dropped, one line, at most TEXTO_VOZ_MAX characters. */
export function textoParaVoz(t: string): string {
  const s = sinInvisibles(String(t ?? "").toWellFormed(), " ", "\t\n\r")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/?[A-Za-z][^>]*>/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\bhttps?:\/\/\S+/gi, " ")
    .replace(/`{1,3}/g, "")
    .replace(/(^|\s)#{1,6}\s+/g, "$1")
    .replace(/[*_~]{1,3}(?=\S)([^*_~]*?\S)[*_~]{1,3}/g, "$1")
    .replace(/[*~]+/g, "")
    .replace(/\s+/g, " ").trim();
  return s.length <= TEXTO_VOZ_MAX ? s : recorta(s, TEXTO_VOZ_MAX).replace(/\s+\S*$/, "").trim() || recorta(s, TEXTO_VOZ_MAX);
}

/** Volume (0–1) by distance: full up to PLENO_M, fading linearly to SUELO_VOLUMEN at ALCANCE_M, 0 beyond. The device voice cannot be panned (it does not go through the audio graph), so distance is what places it. */
export function volumenPorDistancia(d: number): number {
  if (!Number.isFinite(d) || d > ALCANCE_M) return 0;
  if (d <= PLENO_M) return 1;
  return 1 - (1 - SUELO_VOLUMEN) * ((d - PLENO_M) / (ALCANCE_M - PLENO_M));
}

export type Entrada = {
  /** The line came from this kind of chat message: only the near chat is spoken (a zone line is read, not said). */
  tipo: "cerca" | "zona" | "antes" | "aviso";
  /** The server's `ia` feature lists the speaker as an AI. */
  esIA: boolean;
  /** The line is this page's own player's. */
  tuyo: boolean;
  activa: boolean;
  /** The tab is hidden: no audio (phones stay cool). */
  oculta: boolean;
  /** Metres to the speaker, null = unknown. */
  distancia: number | null;
};
export type Decision = { hablar: true; volumen: number } | { hablar: false; motivo: "apagada" | "no-es-ia" | "no-es-cerca" | "tuyo" | "oculta" | "lejos" };

/** Should this line be spoken, and how loud (before the notices volume)? Pure; the order of the reasons is the order the page checks. */
export function decidir(e: Entrada): Decision {
  if (!e.activa) return { hablar: false, motivo: "apagada" };
  if (e.tipo !== "cerca") return { hablar: false, motivo: "no-es-cerca" };
  if (!e.esIA) return { hablar: false, motivo: "no-es-ia" };
  if (e.tuyo) return { hablar: false, motivo: "tuyo" };
  if (e.oculta) return { hablar: false, motivo: "oculta" };
  const v = e.distancia === null ? 0 : volumenPorDistancia(e.distancia);
  return v > 0 ? { hablar: true, volumen: v } : { hablar: false, motivo: "lejos" };
}
