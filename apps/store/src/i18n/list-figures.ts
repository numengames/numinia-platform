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
}

const ES: ListFiguresWords = {
  label: '{list} en cifras',
  communities: 'comunidades',
  places: 'lugares con alguien',
  comingEncounters: 'encuentros por venir',
  worlds: 'mundos',
  encounters: 'encuentros por venir',
};

const EN: ListFiguresWords = {
  label: '{list} in figures',
  communities: 'communities',
  places: 'places with someone',
  comingEncounters: 'coming encounters',
  worlds: 'worlds',
  encounters: 'coming encounters',
};

export const LIST_FIGURES_UI: Readonly<Record<SupportedLocale, ListFiguresWords>> = {
  es: ES,
  en: EN,
  ja: EN,
  ko: EN,
  'pt-br': EN,
};
