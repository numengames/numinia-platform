/**
 * The words of a community's cover (components/communities/CommunityPage.astro):
 * its figures, its three doors and the encounters it has held. Spanish and
 * English; the other locales read English, as the lists' figures do.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface CommunityCoverWords {
  /** The figures' group name for a screen reader: «{name} en cifras». */
  readonly figuresLabel: string;
  readonly comingOne: string;
  readonly comingMany: string;
  readonly heldOne: string;
  readonly heldMany: string;

  readonly doorEncounter: string;
  /** The community has encounters on file but none coming. */
  readonly noNext: string;
  /** The community has no encounter on file at all. */
  readonly noEncounters: string;
  /** «{title}» is the last held encounter's name, «{when}» its day. */
  readonly lastOne: string;
  readonly seeEncounter: string;
  readonly subscribe: string;

  readonly doorWorld: string;
  readonly worldsOfTheCity: string;
  /** The door of a community that lists worlds the city does not open yet. */
  readonly worldsOfCommunity: string;

  readonly doorArchive: string;
  /** The community keeps an archive text. */
  readonly archiveHas: string;
  readonly archiveBare: string;
  readonly archiveText: string;
  readonly archiveOpen: string;

  readonly doneTitle: string;
  readonly allEncounters: string;
  readonly liveTitle: string;
}

const ES: CommunityCoverWords = {
  figuresLabel: '{name} en cifras',
  comingOne: 'encuentro próximo',
  comingMany: 'encuentros próximos',
  heldOne: 'ya celebrado',
  heldMany: 'ya celebrados',

  doorEncounter: 'Su próximo encuentro',
  noNext: 'Todavía no ha publicado el próximo',
  noEncounters: 'Todavía no ha publicado ninguno',
  lastOne: 'El último: {title} · {when}',
  seeEncounter: 'Ver el encuentro',
  subscribe: 'Suscribirte a su calendario',

  doorWorld: 'Su mundo',
  worldsOfTheCity: 'Ver los mundos de la ciudad',
  worldsOfCommunity: 'Ver sus mundos',

  doorArchive: 'Su archivo',
  archiveHas: 'Lo que guarda',
  archiveBare: 'Todavía sin archivo',
  archiveText: 'Lo que ha escrito y decidido, para leerlo sin salir de Numinia.',
  archiveOpen: 'Ver su archivo',

  doneTitle: 'Lo que ya han hecho',
  allEncounters: 'Ver todos sus encuentros',
  liveTitle: 'Publicados desde Numinia',
};

const EN: CommunityCoverWords = {
  figuresLabel: '{name} in figures',
  comingOne: 'coming encounter',
  comingMany: 'coming encounters',
  heldOne: 'already held',
  heldMany: 'already held',

  doorEncounter: 'Its next encounter',
  noNext: 'It has not published the next one yet',
  noEncounters: 'It has not published any yet',
  lastOne: 'The last one: {title} · {when}',
  seeEncounter: 'See the encounter',
  subscribe: 'Subscribe to its calendar',

  doorWorld: 'Its world',
  worldsOfTheCity: "See the city's worlds",
  worldsOfCommunity: 'See its worlds',

  doorArchive: 'Its archive',
  archiveHas: 'What it keeps',
  archiveBare: 'No archive yet',
  archiveText: 'What it has written and decided, to read without leaving Numinia.',
  archiveOpen: 'See its archive',

  doneTitle: 'What they have already done',
  allEncounters: 'See all its encounters',
  liveTitle: 'Published from Numinia',
};

export const COMMUNITY_COVER_UI: Readonly<Record<SupportedLocale, CommunityCoverWords>> = {
  es: ES,
  en: EN,
  ja: EN,
  ko: EN,
  'pt-br': EN,
};
