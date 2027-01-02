// misiones — the loaded adventure in another language. Pure. The server plays ONE adventure (`Estado.A`): steps, conditions, places and
// progress are always read from it. A version of it only lends its words to what one player is sent.
import { corta } from "./formato.ts";
import type { Aventura, Mision } from "./formato.ts";
import { bloques } from "./evaluacion.ts";
import type { Resultado } from "./evaluacion.ts";

/** `base` with the words of `t` (the same files read in another language). What `t` could not load keeps the words of `base`, and a
 * translation that names one grupo in two ways keeps the grupos of `base`: they decide which steps go together. */
export function conPalabras(base: Aventura, t: Aventura): Aventura {
  const de = <T>(b: ReadonlyMap<string, T>, o: ReadonlyMap<string, T>) => new Map([...b].map(([id, x]) => [id, o.get(id) ?? x]));
  const mision = (m: Mision): Mision => {
    const o = t.misiones.get(m.id);
    if (!o || o.pasos.length !== m.pasos.length) return m;
    if (JSON.stringify(bloques(o)) === JSON.stringify(bloques(m))) return o;
    return { ...o, pasos: o.pasos.map((s, n) => ({ ...s, grupo: m.pasos[n].grupo })) };
  };
  return { ...base, misiones: new Map([...base.misiones].map(([id, m]) => [id, mision(m)])), pnjs: de(base.pnjs, t.pnjs), cosas: de(base.cosas, t.cosas), secuencias: de(base.secuencias, t.secuencias) };
}

/** A saved result (its topics to review were written with the words of `m`) as the card of `t`, the same quest in another language, says it. */
export function resultadoEn(r: Resultado, m: Mision, t: Mision): Resultado {
  if (m === t || !r.repasar?.length) return r;
  const tema = (x: Mision, n: number) => corta(x.pasos[n].tema ?? x.pasos[n].texto, 40);
  return { ...r, repasar: r.repasar.map((q) => { const n = m.pasos.findIndex((_, i) => tema(m, i) === q.tema); return n < 0 ? q : { ...q, tema: tema(t, n) }; }) };
}

/** The adventure's own sentences from the words of `base` to those of `t`; any other text (what a person wrote) comes back as it is. */
export function diccionario(base: Aventura, t: Aventura): (texto: string) => string {
  const m = new Map<string, string>();
  const anda = (a: unknown, b: unknown): void => {
    if (typeof a === "string") { if (typeof b === "string" && a !== b && !m.has(a)) m.set(a, b); return; }
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return;
    for (const k of Object.keys(a)) anda((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]);
  };
  for (const k of ["misiones", "pnjs", "cosas"] as const) for (const [id, x] of base[k]) anda(x, t[k].get(id));
  return (texto) => m.get(texto) ?? texto;
}
