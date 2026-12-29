/**
 * The identities of the manual as readable records: the same domain
 * constants the old identities page listed, plus what each one gives and
 * what it is tied to.
 */
import {
  ARCHETYPES,
  COMPETENCES,
  DISTRICTS,
  FACTIONS,
  FACTION_COMPETENCES,
  GUILDS,
  GUILD_COMPETENCES,
  HUMORS,
  SPECIES,
  SPECIES_COMPETENCES,
  type SupportedLocale,
} from '@numinia/domain';

export const IDENTITY_FAMILIES = [
  'species',
  'guild',
  'faction',
  'district',
  'archetype',
  'humor',
  'competence',
] as const;
export type IdentityFamily = (typeof IDENTITY_FAMILIES)[number];

type Text = Readonly<Record<SupportedLocale, string>>;

export interface Identity {
  /** `<family>-<domain id>`: also the last part of its address. */
  readonly id: string;
  readonly family: IdentityFamily;
  readonly name: Text;
  readonly description: Text;
  /** The other lines the domain holds about it. */
  readonly extra: readonly Text[];
  /** Competences it gives a character (ids of identities). */
  readonly gives: readonly string[];
  readonly related: readonly string[];
}

interface Source {
  readonly id: string;
  readonly name: Text;
  readonly description: Text;
}

const ids = (family: IdentityFamily, list: readonly string[]): string[] =>
  list.map((id) => `${family}-${id}`);

function family<T extends Source>(
  kind: IdentityFamily,
  list: readonly T[],
  more: (entry: T) => Partial<Pick<Identity, 'extra' | 'gives' | 'related'>> = () => ({}),
): Identity[] {
  return list.map((entry) => ({
    id: `${kind}-${entry.id}`,
    family: kind,
    name: entry.name,
    description: entry.description,
    extra: [],
    gives: [],
    related: [],
    ...more(entry),
  }));
}

export const IDENTITIES: readonly Identity[] = [
  ...family('species', SPECIES, (entry) => ({
    extra: [entry.character, entry.forceField],
    gives: ids('competence', SPECIES_COMPETENCES[entry.id]),
  })),
  ...family('guild', GUILDS, (entry) => ({
    gives: ids('competence', GUILD_COMPETENCES[entry.id]),
    related: ids(
      'archetype',
      ARCHETYPES.filter((item) => item.alignedGuilds.includes(entry.id)).map((item) => item.id),
    ),
  })),
  ...family('faction', FACTIONS, (entry) => ({
    gives: ids('competence', FACTION_COMPETENCES[entry.id]),
    related: ids('district', [entry.districtId]),
  })),
  ...family('district', DISTRICTS, (entry) => ({
    related: ids('faction', [entry.factionId]),
  })),
  ...family('archetype', ARCHETYPES, (entry) => ({
    related: [...ids('guild', entry.alignedGuilds), ...ids('faction', entry.alignedFactions)],
  })),
  ...family('humor', HUMORS, (entry) => ({ extra: [entry.temperament] })),
  ...family('competence', COMPETENCES),
];

export function identityOf(id: string): Identity | undefined {
  return IDENTITIES.find((entry) => entry.id === id);
}
