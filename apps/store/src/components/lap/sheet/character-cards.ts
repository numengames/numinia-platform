/**
 * The character page outside the island: the cards of the common list, the
 * head's words and what the island is given from the server.
 */
import type { CharacterWords } from '../../../i18n/personaje';
import type { LapSheet } from '../../../lib/lap/sheet';
import { addItems, refreshList, type LateItem } from '../../piezas/lista-cliente';
import type { SheetLabels, SheetOptions } from './sheet-props';

export interface Entry {
  readonly id: string;
  readonly name: string;
  readonly about: string;
}

export interface CharacterData {
  readonly words: CharacterWords;
  /** Manual text of each domain id the cards name. */
  readonly about: Readonly<Record<string, string>>;
  readonly species: readonly Entry[];
  readonly rewards: readonly Entry[];
  readonly seasons: readonly string[];
  /** Avatar id → face picture, and its page (where the 3D viewer lives). */
  readonly faces: Readonly<Record<string, { readonly face: string; readonly href: string }>>;
  readonly blankSheetHref: string;
  readonly adventuresHref: string;
}

export const LIST_ID = 'traits';
const NOTHING = '— — —';

type Option = { readonly id: string; readonly label: string };
type Group = 'who' | 'does' | 'won';
type CardIcon = NonNullable<LateItem['icon']>;

const labelOf = (list: readonly Option[], id: string): string =>
  list.find((option) => option.id === id)?.label ?? '';

export function characterCards(
  sheet: LapSheet,
  options: SheetOptions,
  labels: SheetLabels,
  data: CharacterData,
  won: readonly Entry[],
): LateItem[] {
  const words = data.words;
  const { identity } = sheet;
  const fields: Readonly<Record<string, string | undefined>> = labels.fields;
  const guild = options.guilds.find((option) => option.id === identity.guild);
  const branch = guild?.branches.find((option) => option.id === identity.branch);
  const card = (
    id: string,
    name: string,
    group: Group,
    icon: CardIcon,
    value: string,
    about = '',
  ): LateItem => ({
    id,
    name,
    kind: group === 'won' ? words.reward : words[group],
    icon,
    text: [value || NOTHING, about].filter(Boolean).join('. '),
    cells: { kind: words[group], value: value || undefined },
    filters: [group],
  });
  const who = (
    id: string,
    icon: CardIcon,
    list: readonly Option[],
    value: string,
    extra: readonly string[] = [],
  ): LateItem =>
    card(
      id,
      fields[id] ?? id,
      'who',
      icon,
      [labelOf(list, value), ...extra].filter(Boolean).join(' · '),
      data.about[value] ?? '',
    );
  const scored = (rows: readonly (readonly [string, number])[]): string =>
    rows
      .filter(([, points]) => points > 0)
      .map(([label, points]) => `${label} ${points}`)
      .join(' · ');

  return [
    who('species', 'user', options.species, identity.species),
    who('guild', 'users', options.guilds, identity.guild, [
      labelOf(guild?.branches ?? [], identity.branch),
      labelOf(branch?.houses ?? [], identity.house),
    ]),
    who('faction', 'shield-check', options.factions, identity.faction),
    who('district', 'map-pin', options.districts, identity.district),
    who('archetype', 'sparkle', options.archetypes, identity.archetype),
    card(
      'attributes',
      words.attributes,
      'does',
      'lightning',
      scored(
        Object.entries(sheet.attributes).map(
          ([key, points]) => [fields[key] ?? key, points] as const,
        ),
      ),
    ),
    card(
      'competences',
      words.competences,
      'does',
      'wrench',
      scored(
        options.competences.map(
          (option) =>
            [
              option.label,
              (sheet.competences as Readonly<Record<string, number | undefined>>)[option.id] ?? 0,
            ] as const,
        ),
      ),
    ),
    card(
      'aptitudes',
      words.aptitudes,
      'does',
      'scroll',
      sheet.aptitudes
        .filter((aptitude) => aptitude.name)
        .map((aptitude) => `${aptitude.name} ${aptitude.points}`)
        .join(' · '),
    ),
    ...won.map((reward) =>
      card(`won-${reward.id}`, reward.name, 'won', 'package', reward.name, reward.about),
    ),
  ];
}

export function drawCards(items: readonly LateItem[]): void {
  document.getElementById(LIST_ID)?.replaceChildren();
  addItems(LIST_ID, items);
  refreshList(LIST_ID);
}

/** The head is the common record head: only its words change here. */
export function sayHead(name: string, phrase: string): void {
  const title = document.querySelector('[data-section-header] h1');
  if (title) title.textContent = name;
  const line = document.querySelector('[data-section-header] .cab-frase p');
  if (line) line.textContent = phrase;
}
