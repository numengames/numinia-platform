/**
 * The words of the «discover» corner over the city's lists (2026-12-02): one
 * community, one encounter picked at random on each visit, and the worlds'
 * sphere. Spanish and English; the other locales read English until their
 * turn (as the place menu does).
 */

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

export function discoverWords(locale: string): DiscoverWords {
  return locale === 'es' ? ES : EN;
}
