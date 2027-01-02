// «Acciones» (the book's section): every action this world offers, each with an icon, its name, its key and ONE short line.
// Pure: no DOM, so a test can read it. The list is the page's own registry (`ClientRuntime.actions()`, the same one the action bar
// and the help line read), never a hand-written copy; the line is the `description` the feature wrote next to the action (es + en).
// An action whose piece is off in this world (the server does not run it, or its world switch is off) is not offered.
import type { Action, Catalog } from "../../packages/feature/src/index.ts";
import { DESCRIPCION_ACCION_MAX } from "../../packages/feature/src/index.ts";
import { esIdDeHabilidad } from "../../features/lucha/habilidades.ts";

export type AccionLibro = {
  /** The action's id, as the registry has it: what a slot of the bar holds (the drag payload `{ tipo: "accion", id }`). */
  id: string;
  feature: string;
  nombre: string;
  icono: string;
  /** The key that runs it, as a person reads it («H», «Q»); empty = none. */
  tecla: string;
  /** One short line (≤ DESCRIPCION_ACCION_MAX characters). */
  descripcion: string;
  /** An optional second line of facts (the «Spells» page: damage, cooldown, cost); empty = none. */
  datos?: string;
  medidas?: [string, string][];
};

export type EntradaAcciones = {
  /** The page's actions (ClientRuntime.actions()). */
  acciones: readonly Pick<Action, "feature" | "id" | "label" | "key" | "describe" | "description">[];
  /** The server's catalog: the pieces it runs (null before it arrives: nothing is left out for that). */
  catalogo: Pick<Catalog, "features"> | null;
  /** Is a piece switched off in this world? (`funciones` state of that piece.) */
  apagada(pieza: string): boolean;
  /** The key in effect for an action of the key table (teclas.etiqueta); «» = none or not in the table. */
  etiqueta(id: string): string;
  /** How a key code is read («KeyH» → «H»). */
  nombreTecla(code: string): string;
};

/** An icon of the house set (apps/plaza/iconos.ts) for each action id; an id not listed gets «sparkle». A test checks each one exists. */
export const ICONO_DE_ACCION: Readonly<Record<string, string>> = {
  golpear: "sword", impulso: "lightning", voltereta: "arrows-clockwise", despegar: "arrow-up", aterrizar: "arrow-u-up-left", quitarse: "backpack", trepar: "mountains",
  saludar: "hand-waving", bailar: "music-notes", movimientos: "hand-waving", frases: "chat-text", soltar: "hand-grabbing",
  "habilidad-1": "sword", "habilidad-2": "target", "habilidad-3": "sparkle",
  recoger: "fish", levantarse: "user", levantar: "hand-grabbing", pedirAyuda: "bell", rendirse: "arrow-counter-clockwise", pasar: "flag", consultar: "clock", lanzar: "paper-plane-right",
};
export const ICONO_POR_DEFECTO = "sparkle";

/** Two actions are the same entry when they share an id (the bar, the key and the agents name an action by its id alone: the staff's «soltar» and
 * the floor things' «soltar» both answer Q). The one that carries the key speaks for them; else the first. */
const elige = (a: EntradaAcciones["acciones"][number], b: EntradaAcciones["acciones"][number]): boolean => !a.key && !!b.key;

/** The line under the name: the declared `description`; without one, the first sentence of `describe` cut to the limit; without that, the name. */
export function lineaDe(a: Pick<Action, "label" | "describe" | "description">, max = DESCRIPCION_ACCION_MAX): string {
  const t = (a.description ?? a.describe ?? "").replace(/\s+/g, " ").trim();
  if (!t) return a.label;
  const corte = t.search(/[.;](?:\s|$)|\s\(/);
  const f = corte > 12 ? t.slice(0, corte) : t;
  return f.length <= max ? f : f.slice(0, max - 1).trimEnd() + "…";
}

/** Reeling uses the main action; opening the moves wheel uses the gestures key. */
export const idDeTecla = (id: string): string => id === "recoger" ? "usar" : id === "movimientos" ? "gestos" : id;
export function teclaDe(a: Pick<Action, "id" | "key">, etiqueta: (id: string) => string, nombreTecla: (code: string) => string): string {
  return etiqueta(idDeTecla(a.id)) || (a.key ? nombreTecla(a.key) : "");
}

/** Everything this person can put on the bar, in the order the pieces registered it (the kit's abilities included: the «Spells» page lists those). */
export function construirTodas(e: EntradaAcciones): AccionLibro[] {
  const piezas = e.catalogo ? new Set(e.catalogo.features.map((f) => f.id)) : null;
  const porId = new Map<string, EntradaAcciones["acciones"][number]>();
  for (const a of e.acciones) {
    if ((piezas && !piezas.has(a.feature)) || e.apagada(a.feature)) continue;
    const antes = porId.get(a.id);
    if (!antes || elige(antes, a)) porId.set(a.id, a);
  }
  return [...porId.values()].map((a) => ({
    id: a.id, feature: a.feature, nombre: a.label, icono: ICONO_DE_ACCION[a.id] ?? ICONO_POR_DEFECTO,
    tecla: teclaDe(a, e.etiqueta, e.nombreTecla), descripcion: lineaDe(a),
  }));
}

/** The «Actions» page: everything on the bar except the kit's abilities, which have their own page («Spells», libro-conjuros-datos.ts). */
export const construirAcciones = (e: EntradaAcciones): AccionLibro[] => construirTodas(e).filter((a) => !esIdDeHabilidad(a.id));

/** What an action puts on a slot: the drag payload of the shared contract (mime `application/x-numinia-accion`). */
export const MIME_ACCION = "application/x-numinia-accion";
export const cargaDeAccion = (id: string): { tipo: "accion"; id: string } => ({ tipo: "accion", id });
export const textoDeCarga = (c: { tipo: "accion" | "objeto"; id: string }): string => JSON.stringify({ tipo: c.tipo, id: c.id });
