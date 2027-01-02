// capsulas — the kinds of capsule and the ids of their bar actions, apart from the declaration so the page's first load (client.ts) can name them without
// carrying the whole catalogue text (CAP2). Pure.

/** The kinds of capsule, in the order the wire counts them (add new ones at the END). Each one is filled by a piece that registers its kit. */
export const TIPOS = ["estanque", "diana", "canasta"] as const;
/** The id of the action bar entry that throws a capsule of this kind (what a slot of the bar holds: «a:capsula-estanque»; at most 20 characters). */
export const accionDe = (tipo: string): string => `capsula-${tipo}`;
/** The kind an action id throws, or null when it is not a capsule action. */
export const tipoDeAccion = (id: string): string | null => (id.startsWith("capsula-") && (TIPOS as readonly string[]).includes(id.slice(8)) ? id.slice(8) : null);
