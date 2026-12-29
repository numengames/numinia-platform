/**
 * The words of a list's figures (chrome/ListFigures.astro): what each count
 * counts. Spanish and English; the other locales read English.
 */
import type { SupportedLocale } from '@numinia/domain';

export interface ListFiguresWords {
  /** The group's name, for a reader that does not see it: «{list} en cifras». */
  readonly label: string;
  readonly communities: string;
  readonly places: string;
  readonly comingEncounters: string;
  readonly worlds: string;
  readonly encounters: string;
  /** The house's rooms in LAP (2026-12-09): the same figures over their lists. */
  readonly published: string;
  readonly prepared: string;
  readonly running: string;
  readonly stopped: string;
  readonly unreachable: string;
  readonly servers: string;
  readonly answering: string;
  readonly worldsRunning: string;
  /** LAP «Censo»: who has come in. */
  readonly people: string;
  readonly withCommunity: string;
  readonly withoutCommunity: string;
}

const ES: ListFiguresWords = {
  label: '{list} en cifras',
  communities: 'comunidades',
  places: 'lugares con alguien',
  comingEncounters: 'encuentros por venir',
  worlds: 'mundos',
  encounters: 'encuentros por venir',
  published: 'publicadas',
  prepared: 'preparadas',
  running: 'encendidos',
  stopped: 'apagados',
  unreachable: 'sin respuesta',
  servers: 'servidores',
  answering: 'responden',
  worldsRunning: 'mundos encendidos',
  people: 'personas',
  withCommunity: 'con comunidad',
  withoutCommunity: 'sin comunidad',
};

const EN: ListFiguresWords = {
  label: '{list} in figures',
  communities: 'communities',
  places: 'places with someone',
  comingEncounters: 'coming encounters',
  worlds: 'worlds',
  encounters: 'coming encounters',
  published: 'published',
  prepared: 'prepared',
  running: 'running',
  stopped: 'stopped',
  unreachable: 'not answering',
  servers: 'servers',
  answering: 'answering',
  worldsRunning: 'worlds running',
  people: 'people',
  withCommunity: 'in a community',
  withoutCommunity: 'in no community',
};

export const LIST_FIGURES_UI: Readonly<Record<SupportedLocale, ListFiguresWords>> = {
  es: ES,
  en: EN,
  ja: EN,
  ko: EN,
  'pt-br': EN,
};
