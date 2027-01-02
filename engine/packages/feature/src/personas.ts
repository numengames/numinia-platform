// personas: what a feature keeps about ONE person, so it can be handed over and erased.
// Every store declares it (`store: { describe, personas }`): `false` = nothing, or the patterns of the keys that hold it.
// In a pattern `<id>` is the person's id and `*` any one segment (segments are split by «:»; a `~2` page suffix is ignored):
//   "p:<id>"   the whole entry is theirs: exported as it is and deleted
//   "a:*"      an entry of the world that NAMES them inside its value: the feature erases the name itself (api.onPersona)
// Exact patterns, never a loose search: an object or a mission that happens to be called like the id is not touched.

export type Personas = readonly string[] | false;
/** A feature's own part (api.onPersona). `reunir` replaces the generic export; `olvidar` runs before the generic delete:
 * caches in memory, and names inside values that belong to the world (the thing stays, its author goes). */
export type DatosPersona = { reunir?(id: string): Record<string, unknown>; olvidar?(id: string): void };

const PATRON = /^[^\s:<>*]+(:(<id>|\*|[^\s:<>*]+))*$/;
export const COMO_PERSONAS = "declare what this store keeps about each person: personas: [\"p:<id>\"] (the keys that are theirs; \"a:*\" when their id is inside the value, with api.onPersona), or personas: false if it keeps nothing about anybody (docs/extender/datos-de-una-persona.md)";

/** Why a declaration is not valid, or null. */
export function malPersonas(p: unknown): string | null {
  if (p === false) return null;
  if (!Array.isArray(p) || !p.length) return COMO_PERSONAS;
  const mal = p.find((x) => typeof x !== "string" || !PATRON.test(x));
  return mal === undefined ? null : `'${String(mal)}' is not a key pattern; ${COMO_PERSONAS}`;
}
/** Is some of it inside values (a pattern without `<id>`)? Then the feature needs its own `olvidar`. */
export const dentroDeValores = (p: Personas): boolean => p !== false && p.some((x) => !x.split(":").includes("<id>"));

const casa = (patron: string, clave: string, id: string | null): boolean => {
  const a = patron.split(":"), b = clave.replace(/~\d+$/, "").split(":");
  return a.length === b.length && a.every((x, i) => (x === "*" ? true : x === "<id>" ? b[i] === id : x === b[i]));
};
/** The whole entry belongs to `id`. */
export const claveSuya = (p: Personas, clave: string, id: string): boolean => p !== false && p.some((x) => x.split(":").includes("<id>") && casa(x, clave, id));
/** The entry may name somebody inside its value. */
export const claveConNombres = (p: Personas, clave: string): boolean => p !== false && p.some((x) => !x.split(":").includes("<id>") && casa(x, clave, null));

/** The part of `v` about `id`: the smallest object that names them, never its neighbours. undefined = nothing. */
export function parteDe(v: unknown, id: string): unknown {
  if (v === id || v === `g:${id}`) return v;
  if (Array.isArray(v)) {
    if (v.some((x) => x === id)) return v.every((x) => typeof x === "string") && v.length > 2 ? [id] : v; // [id, name] is one record; a longer list of ids is not
    const l = v.map((x) => parteDe(x, id)).filter((x) => x !== undefined);
    return l.length ? l : undefined;
  }
  if (!v || typeof v !== "object") return undefined;
  const campos = Object.entries(v as Record<string, unknown>);
  if (campos.some(([, x]) => x === id)) return v;
  const l = campos.map(([k, x]) => [k, parteDe(x, id)] as const).filter(([, x]) => x !== undefined);
  return l.length ? Object.fromEntries(l) : undefined;
}

type Almacen = { get(k: string): unknown; set(k: string, v: unknown): boolean; keys(): string[] };
/** Signatures `{ autor, nombre, cuando }` under `prefijo`: the thing stays, nobody signs it. */
export function quitarFirmas(store: Almacen, prefijo: string, id: string): void {
  for (const k of store.keys()) {
    const v = k.startsWith(prefijo) ? store.get(k) as { autor?: unknown } | undefined : undefined;
    if (v?.autor === id) store.set(k, { ...v, autor: null, nombre: null });
  }
}
