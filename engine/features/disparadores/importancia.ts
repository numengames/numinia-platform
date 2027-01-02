// Shared by the wire list and the destinations. Order is also the filter order.
import { ACCIONES } from "./feature.ts";
import { FRASES, idiomaDe } from "./cable-frase.ts";
import type { ContextoCable, Opcion } from "./cable-huecos.ts";

export const FAMILIAS = {
  mision:   { color: "#EFA517", icono: "flag" },
  mueve:    { color: "#5D9BD6", icono: "map-pin" },
  efectos:  { color: "#8FC46B", icono: "sparkle" },
  decorado: { color: "#8A7D72", icono: "eye" },
  roto:     { color: "#F35059", icono: "prohibit" },
} as const;
export type Familia = keyof typeof FAMILIAS;
/** Supply only catalogues known to be complete. An absent catalogue is not an empty world. */
export type ContextoImportancia = Partial<ContextoCable> & { idsObjetos?: ReadonlySet<string>; aspectos?: Opcion[] };

const existe = (lista: Opcion[] | undefined, id: unknown): id is string =>
  typeof id === "string" && !!id.trim() && (!lista || lista.some((o) => o.valor === id));

/** Diagnostic only. The server still validates saves and resolves the actual destination. */
export function familiaDe(receptor: unknown, ctx: ContextoImportancia = {}): Familia {
  if (!receptor || typeof receptor !== "object") return "roto";
  const r = receptor as Record<string, unknown>;
  const objeto = () => typeof r.objeto === "string" && (ctx.idsObjetos?.has(r.objeto) || existe(ctx.objetos, r.objeto));
  const punto = () => Number.isFinite(r.x) && Number.isFinite(r.z);
  switch (r.accion) {
    case "da_paso": return existe(ctx.misiones, r.mision) && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(r.mision) ? "mision" : "roto";
    case "teletransporta": return punto() ? "mueve" : "roto";
    case "abre_enlace": return typeof r.enlace === "string" && /^https:\/\/[^\s]{1,190}$/.test(r.enlace) ? "mueve" : "roto";
    case "vuelve_a_seguro": return "mueve";
    case "suena": return existe(ctx.sonidos, r.sonido) && /^[a-z0-9_-]{1,32}$/.test(r.sonido) ? "efectos" : "roto";
    case "explota":
      if (r.sitio && r.sitio !== "aire" && r.sitio !== "suelo") return "roto";
      if (r.tamano != null && r.tamano !== "" && !Number.isFinite(r.tamano)) return "roto";
      return (r.objeto ? objeto() : punto()) ? "efectos" : "roto";
    case "muestra": case "oculta": return objeto() ? "decorado" : "roto";
    case "mueve":
      if (r.lado && r.lado !== "a" && r.lado !== "b") return "roto";
      return existe(ctx.movedores, r.objeto) ? "decorado" : "roto";
    case "da_aspecto":
      if (r.aspecto === "propio") return "decorado";
      return existe(ctx.aspectos, r.aspecto) && /^[a-z0-9][a-z0-9-]{0,31}$/.test(r.aspecto) ? "decorado" : "roto";
    default: return typeof r.accion === "string" && r.accion.trim() ? "decorado" : "roto";
  }
}

export const ORDEN_FAMILIAS = Object.keys(FAMILIAS) as Familia[];

/** A broken branch must be visible even when another receiver advances the story. */
export function familiaPrincipal(familias: readonly Familia[]): Familia {
  if (familias.includes("roto")) return "roto";
  return ORDEN_FAMILIAS.find((f) => familias.includes(f)) ?? "decorado";
}

/** The same short, localised verb and house icon for a pill, a pin or an off-map badge. */
export function estiloDe(receptor: unknown, ctx: ContextoImportancia = {}, idioma = "es") {
  const familia = familiaDe(receptor, ctx);
  const t = FRASES[idiomaDe(idioma)];
  const accion = ACCIONES.find((a) => a === (receptor as { accion?: unknown } | null)?.accion);
  const { color, icono } = FAMILIAS[familia];
  const verbo = t[`verbo.${accion ?? "otro"}`];
  return { familia, color, icono: accion === "suena" && familia !== "roto" ? "music-notes" : icono, verbo };
}
