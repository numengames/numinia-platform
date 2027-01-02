// identidad/i1: joining two progresses of one person, and moving a store's keys from the guest id to the pass.
import type { ServerApi } from "./servidor-api.ts";

/** identidad/i1: two progresses of one person, joined so nothing is lost: arrays are the union (in order, the `sub` side
 * first), numbers the larger one (a quest's `paso`, a counter: the more advanced wins), objects key by key, and for the
 * rest `sub`'s value stays unless it is empty. Pure; exported so a feature's own onAdoptar can use the same rule. */
export function fusionar(a: unknown, b: unknown): unknown {
  if (Array.isArray(a) && Array.isArray(b)) { const vistos = new Set(a.map((x) => JSON.stringify(x))); return [...a, ...b.filter((x) => !vistos.has(JSON.stringify(x)))]; }
  if (typeof a === "number" && typeof b === "number") return Math.max(a, b);
  if (a && b && typeof a === "object" && typeof b === "object") {
    const o: Record<string, unknown> = { ...(a as Record<string, unknown>) };
    for (const [k, v] of Object.entries(b as Record<string, unknown>)) o[k] = k in o ? fusionar(o[k], v) : v;
    return o;
  }
  return a === undefined || a === null || a === "" ? b : a;
}
/** identidad/i1: the generic move of one store: every key `<p>:<invitado>` or `<p>:<invitado>~n` goes to the same key
 * with `sub`, joined with `fusionar` if `sub` already had it. Returns how many keys moved. A joined value past
 * STORE_VALUE_MAX stays as it was (both keys kept: nothing lost, said in the log). */
export function adoptarClaves(store: Pick<ServerApi["store"], "get" | "set" | "delete" | "keys">, invitado: string, sub: string): number {
  let n = 0;
  const sufijo = `:${invitado}`;
  for (const k of store.keys()) {
    const i = k.lastIndexOf(sufijo), resto = i < 0 ? null : k.slice(i + sufijo.length);
    if (resto === null || (resto !== "" && !/^~\d+$/.test(resto))) continue;
    const destino = `${k.slice(0, i)}:${sub}${resto}`;
    const v = store.get(destino) === undefined ? store.get(k) : fusionar(store.get(destino), store.get(k));
    if (store.set(destino, v)) { store.delete(k); n++; }
  }
  return n;
}
