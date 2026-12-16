/**
 * Adventure ficha builder — constructs a Ficha from season door data.
 *
 * Adventures (season doors) belong to the 'activities-events' family and
 * include relations to the world where they occur, plus own rows for
 * duration, difficulty, puzzle type, and access requirements.
 */

import type {
  Ficha,
  FichaOwnRow,
  FichaRelation,
  SupportedLocale,
  Adventure,
} from '@numinia/domain';

/** Labels needed for building adventure own rows. */
export interface AdventureOwnLabels {
  readonly duration: string;
  readonly difficulty: string;
  readonly puzzle: string;
  readonly access: string;
  readonly minutes: string;
  readonly passOnly: string;
  readonly everyone: string;
}

/** Puzzle type translations. */
export interface PuzzleLabels {
  readonly none: string;
  readonly light: string;
  readonly medium: string;
  readonly heavy: string;
}

/** Build the own rows for an adventure ficha. */
export function buildAdventureOwnRows(
  door: Adventure,
  locale: SupportedLocale,
  labels: AdventureOwnLabels,
  puzzleLabels: PuzzleLabels,
): readonly FichaOwnRow[] {
  const rows: FichaOwnRow[] = [];

  // Duration
  rows.push({
    label: {
      es: labels.duration,
      en: labels.duration,
      ja: labels.duration,
      ko: labels.duration,
      'pt-br': labels.duration,
    },
    value: labels.minutes.replace('{m}', String(door.durationMinutes)),
  });

  // Difficulty (1-5 scale)
  rows.push({
    label: {
      es: labels.difficulty,
      en: labels.difficulty,
      ja: labels.difficulty,
      ko: labels.difficulty,
      'pt-br': labels.difficulty,
    },
    value: `${'●'.repeat(door.difficulty)}${'○'.repeat(5 - door.difficulty)} (${door.difficulty}/5)`,
  });

  // Puzzle
  const puzzleLabel = puzzleLabels[door.puzzle as keyof PuzzleLabels] ?? door.puzzle;
  rows.push({
    label: {
      es: labels.puzzle,
      en: labels.puzzle,
      ja: labels.puzzle,
      ko: labels.puzzle,
      'pt-br': labels.puzzle,
    },
    value: puzzleLabel,
  });

  // Access
  rows.push({
    label: {
      es: labels.access,
      en: labels.access,
      ja: labels.access,
      ko: labels.access,
      'pt-br': labels.access,
    },
    value: door.requiresPass ? labels.passOnly : labels.everyone,
  });

  return rows;
}

/** Build the "occurs in" relation for an adventure. */
export function buildAdventureRelations(
  door: Adventure,
  worldName: string,
  worldHref: string,
): readonly FichaRelation[] {
  // If the adventure has no world URL, no relation
  if (!door.worldUrl) return [];

  return [
    {
      verb: 'occurs-in',
      items: [
        {
          id: door.id,
          name: worldName,
          type: 'world',
          href: worldHref,
        },
      ],
    },
  ];
}

/** Map door state to ficha status string. */
export function doorStateToStatus(state: 'done' | 'current' | 'fog' | 'locked'): string {
  switch (state) {
    case 'done':
      return 'completed';
    case 'current':
      return 'active';
    case 'fog':
      return 'unrevealed';
    case 'locked':
      return 'locked';
  }
}

/** Build a full Ficha from adventure data. */
export function buildAdventureFicha(
  door: Adventure,
  state: 'done' | 'current' | 'fog' | 'locked',
  locale: SupportedLocale,
  seasonName: string,
  worldName: string,
  worldHref: string,
  labels: AdventureOwnLabels,
  puzzleLabels: PuzzleLabels,
): Ficha {
  const ownRows = buildAdventureOwnRows(door, locale, labels, puzzleLabels);
  const relations = buildAdventureRelations(door, worldName, worldHref);

  return {
    family: 'activities-events',
    type: 'adventure',
    status: doorStateToStatus(state),
    id: door.id,
    name: door.name[locale],
    aliases: [],
    summary: door.description[locale],
    version: '1.0',
    updated: new Date().toISOString(),
    licence: {
      spdx: 'CC-BY-NC-SA-4.0',
      holder: 'Numen Games',
      permission: 'verified',
    },
    authorship: 'Numen Games',
    owner: 'Numen Games',
    digitalSourceType: 'human',
    epistemic: '',
    pragmatic: '',
    audience: [],
    relations,
    ownRows,
    previewKind: 'none',
  };
}
