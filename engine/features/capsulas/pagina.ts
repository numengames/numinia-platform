// capsulas — what the page's pieces share about the box (CAP2): the action bar's entries, the Bag's «Capsules» tab and the box's own panel all read it.
// The lazy chunk (apps/plaza/capsulas.ts) plugs its controller in the first time the world says the capsules are on; until then, and in a world where they
// are off, everything here reads empty (no tab, no available action). Pure: no DOM, no network, nothing per frame; it only forwards.
export type Res = { ok: true } | { ok: false; why: string };
/** What the chunk plugs in. */
export type Enlace = {
  tipos(): readonly string[];
  afuera(): readonly { id: string; tipo: string }[];
  max(): number;
  lanzar(tipo: string): Res;
  recogerTodas(): Res;
  /** The kind's name (in the page's language) and its colour. */
  describir(tipo: string): { nombre: string; color: string };
  /** Calls `fn` whenever the box changes; returns the way to stop. */
  alCambiar(fn: () => void): () => void;
};
const NADA: readonly never[] = [];
const SIN: Res = { ok: false, why: "the capsules are not on in this world" };

export function crearPagina() {
  let e: Enlace | null = null, quitar: (() => void) | null = null;
  const oyentes = new Set<() => void>();
  const avisar = (): void => { for (const f of [...oyentes]) { try { f(); } catch { /* a listener of the page must not stop the rest */ } } };
  return {
    /** The chunk plugs in (or `null` unplugs). */
    enlazar(x: Enlace | null): void { quitar?.(); quitar = null; e = x; if (x) quitar = x.alCambiar(avisar); avisar(); },
    /** The kinds this world's box offers now (empty: the piece is off or has not loaded). */
    tipos: (): readonly string[] => e?.tipos() ?? NADA,
    afuera: (): readonly { id: string; tipo: string }[] => e?.afuera() ?? NADA,
    max: (): number => e?.max() ?? 1,
    describir: (tipo: string): { nombre: string; color: string } => e?.describir(tipo) ?? { nombre: tipo, color: "#888" },
    lanzar: (tipo: string): Res => (e ? e.lanzar(tipo) : SIN),
    recogerTodas: (): Res => (e ? e.recogerTodas() : SIN),
    alCambiar(fn: () => void): () => void { oyentes.add(fn); return () => { oyentes.delete(fn); }; },
  };
}
/** One per page (tests make their own). */
export const capsulasPagina = crearPagina();
