/** One fact of a thing: its card shows the value under the field, its row both. */
import type { ListItem, PieceIcon } from '../piezas/tipos';

export type FactGroup = 'file' | 'rights' | 'use';

export interface Fact {
  readonly id: string;
  readonly label: string;
  readonly value: string | undefined;
  readonly group: FactGroup;
  readonly icon: PieceIcon;
  readonly href?: string | undefined;
}

export const DASH = '—';

export function factItems(facts: readonly Fact[]): ListItem[] {
  return facts.map((fact) => ({
    id: fact.id,
    name: fact.value || DASH,
    kind: fact.label,
    text: fact.label,
    icon: fact.icon,
    ...(fact.href ? { href: fact.href } : {}),
    cells: { name: fact.label, value: fact.value || undefined },
    filters: [`d-${fact.group}`],
    search: `${fact.label} ${fact.value ?? ''}`,
  }));
}
