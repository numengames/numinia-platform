/**
 * The search dialog's words. Spanish and English; the other locales read
 * English until their turn (as the place menu does).
 */

import type { SearchKind } from '../lib/search';

export interface SearchWords {
  readonly title: string;
  readonly placeholder: string;
  readonly hint: string;
  readonly none: string;
  readonly failed: string;
  readonly close: string;
  readonly keys: string;
  readonly kinds: Readonly<Record<SearchKind, string>>;
}

const ES: SearchWords = {
  title: 'Buscar en la ciudad',
  placeholder: 'Comunidades, encuentros, mundos…',
  hint: 'Escribe para buscar comunidades, encuentros, mundos y pantallas.',
  none: 'Nada con ese nombre.',
  failed: 'No se ha podido leer la ciudad. Prueba otra vez.',
  close: 'Cerrar',
  keys: '↑ ↓ para moverte · Intro para abrir · Esc para cerrar',
  kinds: { community: 'Comunidades', encounter: 'Encuentros', world: 'Mundos', page: 'Pantallas' },
};

const EN: SearchWords = {
  title: 'Search the city',
  placeholder: 'Communities, encounters, worlds…',
  hint: 'Type to search communities, encounters, worlds and screens.',
  none: 'Nothing by that name.',
  failed: 'The city could not be read. Try again.',
  close: 'Close',
  keys: '↑ ↓ to move · Enter to open · Esc to close',
  kinds: { community: 'Communities', encounter: 'Encounters', world: 'Worlds', page: 'Screens' },
};

export function searchWords(locale: string): SearchWords {
  return locale === 'es' ? ES : EN;
}
