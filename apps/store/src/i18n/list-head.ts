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
  /** The house's rooms: their bar's words. */
  readonly search: string;
  readonly filterLabel: string;
  readonly filterAll: string;
  readonly noneFound: string;
  readonly countOf: string;
  readonly visibility: string;
  readonly person: string;
  readonly firstSeen: string;
  readonly lastSeen: string;
  readonly communities: string;
  readonly server: string;
  readonly charts: string;
  readonly byServer: string;
  readonly serversRoom: string;
  readonly viewLabel: string;
  readonly viewGrid: string;
  readonly viewList: string;
  readonly withCommunity: string;
  readonly withoutCommunity: string;
  readonly roleHere: string;
  readonly cityRank: string;
  readonly noRole: string;
  readonly others: string;
  readonly ownersOnly: string;
  readonly searchEncounters: string;
  readonly searchWorlds: string;
  readonly upcoming: string;
  readonly held: string;
  readonly mayEnter: string;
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
  search: 'Buscar',
  filterLabel: 'Filtro',
  filterAll: 'Todas',
  noneFound: 'Nada coincide con lo que buscas.',
  countOf: '{n} de {m}',
  visibility: 'Visibilidad',
  person: 'Persona',
  firstSeen: 'Primera vez',
  lastSeen: 'Última vez',
  communities: 'Comunidades',
  server: 'Servidor',
  charts: 'Gráficas',
  byServer: 'En marcha, por servidor',
  serversRoom: 'Abrir la sala de servidores',
  viewLabel: 'Vista',
  viewGrid: 'Cuadrícula',
  viewList: 'Lista',
  withCommunity: 'Con comunidad',
  withoutCommunity: 'Sin comunidad',
  roleHere: 'Rol aquí',
  cityRank: 'Rango en la ciudad',
  noRole: 'Sin rol',
  others: 'Otros',
  ownersOnly: 'Solo titulares',
  searchEncounters: 'Encuentro o lugar',
  searchWorlds: 'Nombre del mundo',
  upcoming: 'Próximos',
  held: 'Ya celebrados',
  mayEnter: 'Pueden entrar',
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
  search: 'Search',
  filterLabel: 'Filter',
  filterAll: 'All',
  noneFound: 'Nothing matches your search.',
  countOf: '{n} of {m}',
  visibility: 'Visibility',
  person: 'Person',
  firstSeen: 'First time',
  lastSeen: 'Last time',
  communities: 'Communities',
  server: 'Server',
  charts: 'Charts',
  byServer: 'Running, by server',
  serversRoom: 'Open the servers room',
  viewLabel: 'View',
  viewGrid: 'Grid',
  viewList: 'List',
  withCommunity: 'In a community',
  withoutCommunity: 'In no community',
  roleHere: 'Role here',
  cityRank: 'Rank in the city',
  noRole: 'No role',
  others: 'Others',
  ownersOnly: 'Owners only',
  searchEncounters: 'Encounter or place',
  searchWorlds: 'World’s name',
  upcoming: 'Coming',
  held: 'Already held',
  mayEnter: 'May enter',
};

export const LIST_HEAD_UI: Readonly<Record<SupportedLocale, ListHeadWords>> = {
  es,
  en,
  ja: en,
  ko: en,
  'pt-br': en,
};
