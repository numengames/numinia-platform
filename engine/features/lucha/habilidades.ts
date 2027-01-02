// lucha — ability kits (combat level 2). A kit is a table: damage, cooldown, Carga cost and Carga generated per ability,
// read by the server (decides) and later by the page (bar, buttons). These are the numbers of combat
// level 2. They exist only in the web engine's real-time combat; the tabletop Tirada de Enfrentamiento is untouched.
// Any world can give its creatures' fighters another kit by adding a table here (R-1: a piece, not a one-off).

export const CARGA_MAX = 100;
export const HZ_HAB = 20;
/** Critical hit (all abilities of the kit, «Resonancia»): chance in percent and damage multiplier. */
export const CRITICO_PCT = 20, CRITICO_X = 2;

export type Habilidad = {
  nombre: string;
  /** Damage on a hit (before any critical). */
  dano: number;
  /** Seconds before the same player may use this ability again. */
  enfriamiento: number;
  /** Carga spent (must be available). */
  coste: number;
  /** Carga gained on a hit. */
  genera: number;
  /** Lore name in the canon's words (short). */
  lore: string;
};

/** Kit of Eclipse Mnémico (first weapon of the manual's «Armas» chapter). */
export const ECLIPSE: Record<string, Habilidad> = {
  "corte-breve": { nombre: "Corte Breve", dano: 12, enfriamiento: 1, coste: 0, genera: 12, lore: "ataque básico con la daga" },
  "incision-semantica": { nombre: "Incisión Semántica", dano: 30, enfriamiento: 4, coste: 30, genera: 0, lore: "la Intervención del arma" },
  "discontinuidad": { nombre: "Discontinuidad", dano: 55, enfriamiento: 8, coste: 55, genera: 0, lore: "el Efecto del arma (finisher)" },
};
export const HABILIDADES = Object.keys(ECLIPSE);

/** The action id an ability has on the page (the bar's slots and the Book's «Spells» page name it): `habilidad-1` … `habilidad-3`, in kit order. */
export const idDeHabilidad = (clave: string): string => `habilidad-${HABILIDADES.indexOf(clave) + 1}`;
/** The kit key an action id stands for, or undefined when the id is not an ability's. */
export function claveDeId(id: string): string | undefined {
  const m = /^habilidad-([1-9])$/.exec(id);
  return m ? HABILIDADES[Number(m[1]) - 1] : undefined;
}
/** Is this action id one of the kit's abilities? (The Book lists those on «Spells», not on «Actions».) */
export const esIdDeHabilidad = (id: string): boolean => claveDeId(id) !== undefined;

/** Ticks of an ability's cooldown. */
export const ticksDe = (h: Habilidad): number => Math.round(h.enfriamiento * HZ_HAB);
/** Carga after a hit/spend, clamped to 0..CARGA_MAX (pure). */
export const cargaTras = (carga: number, h: Habilidad): number => Math.max(0, Math.min(CARGA_MAX, carga - h.coste + h.genera));

/** What the Carga bar shows for a given Carga (pure: the page paints it, tests read it). `listas` = abilities affordable now. */
export function vistaCarga(carga: number): { pct: number; texto: string; listas: Record<string, boolean> } {
  const c = Math.max(0, Math.min(CARGA_MAX, Math.round(Number.isFinite(carga) ? carga : 0)));
  return { pct: c, texto: `Carga ${c}/${CARGA_MAX}`, listas: Object.fromEntries(Object.entries(ECLIPSE).map(([k, h]) => [k, c >= h.coste])) };
}
