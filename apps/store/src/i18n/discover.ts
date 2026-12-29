/**
 * The words of the «discover» corner over the city's lists (2026-12-02): one
 * community, one encounter picked at random on each visit, and the worlds'
 * sphere. An unknown locale reads English.
 */

import type { SupportedLocale } from '@numinia/domain';

export interface DiscoverWords {
  readonly community: string;
  readonly encounter: string;
  /** The tooltip of the sphere: what a click does. */
  readonly openCommunity: string;
  readonly openEncounter: string;
  /** The worlds' corner: the same sphere. */
  readonly world: string;
  readonly openWorld: string;
}

const ES: DiscoverWords = {
  community: 'Descubre una comunidad',
  encounter: 'Descubre un encuentro',
  openCommunity: 'Entrar en la comunidad',
  openEncounter: 'Ver el encuentro',
  world: 'Descubre un mundo',
  openWorld: 'Ver el mundo',
};

const EN: DiscoverWords = {
  community: 'Discover a community',
  encounter: 'Discover an encounter',
  openCommunity: 'Enter the community',
  openEncounter: 'See the encounter',
  world: 'Discover a world',
  openWorld: 'See the world',
};

const JA: DiscoverWords = {
  community: 'コミュニティを見つける',
  encounter: '集まりを見つける',
  openCommunity: 'コミュニティに入る',
  openEncounter: '集まりを見る',
  world: 'ワールドを見つける',
  openWorld: 'ワールドを見る',
};

const KO: DiscoverWords = {
  community: '커뮤니티 발견하기',
  encounter: '모임 발견하기',
  openCommunity: '커뮤니티에 들어가기',
  openEncounter: '모임 보기',
  world: '월드 발견하기',
  openWorld: '월드 보기',
};

const PT: DiscoverWords = {
  community: 'Descubra uma comunidade',
  encounter: 'Descubra um encontro',
  openCommunity: 'Entrar na comunidade',
  openEncounter: 'Ver o encontro',
  world: 'Descubra um mundo',
  openWorld: 'Ver o mundo',
};

const BY_LOCALE: Readonly<Record<string, DiscoverWords>> = { es: ES, ja: JA, ko: KO, 'pt-br': PT };

export function discoverWords(locale: string): DiscoverWords {
  return BY_LOCALE[locale] ?? EN;
}

/** The word written on the sphere of a section's head. */
export const DISCOVER_WORD: Readonly<Record<SupportedLocale, string>> = {
  es: 'Descubre',
  en: 'Discover',
  ja: '見つける',
  ko: '발견하기',
  'pt-br': 'Descubra',
};
