// What a piece keeps about a person. With an identity it goes under their id, where the piece says. Without one there is
// only a seat number, which the next arrival gets: memory only, never written nor read back, dropped when they leave.
import type { ServerApi } from "./index.ts";

/** Where the entries of who has an identity go: the piece's `api.store`, or a Map for what is never saved. */
export type Caja<T> = { get(key: string): T | undefined; set(key: string, value: T): unknown; delete(key: string): unknown };
/** One entry of the person behind `entity`; `clave` builds its key from who they are. */
export type DePersona<T> = {
  get(entity: number, clave: (quien: string) => string): T | undefined;
  set(entity: number, clave: (quien: string) => string, value: T): void;
  delete(entity: number, clave: (quien: string) => string): void;
};

export function porPersona<T>(api: Pick<ServerApi, "who" | "onLeave">, conIdentidad: Caja<T>): DePersona<T> {
  const sueltos = new Map<number, Map<string, T>>(); // seat -> what somebody without identity has while here
  api.onLeave((e) => { sueltos.delete(e); });
  const caja = (e: number, clave: (quien: string) => string): [Caja<T>, string] => {
    const quien = api.who(e)?.id;
    if (quien !== undefined) return [conIdentidad, clave(quien)];
    let suya = sueltos.get(e);
    if (!suya) sueltos.set(e, suya = new Map());
    return [suya, clave(`e${e}`)];
  };
  return {
    get: (e, clave) => { const [c, k] = caja(e, clave); return c.get(k); },
    set: (e, clave, value) => { const [c, k] = caja(e, clave); c.set(k, value); },
    delete: (e, clave) => { const [c, k] = caja(e, clave); c.delete(k); },
  };
}
