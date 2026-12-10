/**
 * The words a home's list is built from (local trial «Tessera»): every room of the
 * home (software, hardware, keys, missions, decisions, library) hands CasaLista.astro
 * the same shape, so every card of the home is the platform's one card.
 */

/** A value as a filter and sort key: no accents, no spaces, lower case. */
export const slug = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'otro';

export interface Opcion {
  readonly valor: string;
  readonly label: string;
  readonly n: number;
}

export interface Grupo {
  readonly id: string;
  readonly label: string;
  readonly opciones: readonly Opcion[];
}

/** How many of each value: the options of one filter group, in the order they first appear. */
export function cuenta<T>(items: readonly T[], label: (item: T) => string): Opcion[] {
  const seen = new Map<string, { label: string; n: number }>();
  for (const item of items) {
    const text = label(item) || '—';
    const entry = seen.get(slug(text)) ?? { label: text, n: 0 };
    entry.n += 1;
    seen.set(slug(text), entry);
  }
  return [...seen].map(([valor, entry]) => ({ valor, label: entry.label, n: entry.n }));
}
