/**
 * The words of a list's head (chrome/ListHead.astro): the columns a list of
 * rows is put in order by. Spanish and English; the other locales read English.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface ListHeadWords {
  /** The group's name, for a reader that does not see it. */
  readonly label: string;
  /** A column's tooltip: «Ordenar por {c}». */
  readonly sortBy: string;
  readonly name: string;
  readonly kind: string;
  readonly place: string;
  readonly next: string;
  readonly state: string;
  readonly world: string;
  readonly owner: string;
  readonly inside: string;
  readonly date: string;
  readonly encounter: string;
  readonly community: string;
  readonly mode: string;
}

const es: ListHeadWords = {
  label: 'Ordenar la lista',
  sortBy: 'Ordenar por {c}',
  name: 'Comunidad',
  kind: 'Qué es',
  place: 'Lugar',
  next: 'Próximo encuentro',
  state: 'Estado',
  world: 'Mundo',
  owner: 'De quién',
  inside: 'Dentro',
  date: 'Fecha',
  encounter: 'Encuentro',
  community: 'Comunidad',
  mode: 'Cómo',
};

const en: ListHeadWords = {
  label: 'Sort the list',
  sortBy: 'Sort by {c}',
  name: 'Community',
  kind: 'What it is',
  place: 'Place',
  next: 'Next encounter',
  state: 'State',
  world: 'World',
  owner: 'Whose',
  inside: 'Inside',
  date: 'Date',
  encounter: 'Encounter',
  community: 'Community',
  mode: 'How',
};

export const LIST_HEAD_UI: Readonly<Record<SupportedLocale, ListHeadWords>> = {
  es,
  en,
  ja: en,
  ko: en,
  'pt-br': en,
};
