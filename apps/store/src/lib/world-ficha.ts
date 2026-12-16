/**
 * World ficha — builds Ficha data from a world card for the universal data sheet.
 *
 * Maps the world's data to the Ficha domain type. The world belongs to the
 * "places" family (Lugares). The preview is its sphere; the primary action
 * is "Enter the world"; the type-specific block shows server + capacity +
 * world-specific tabs (experience, knowledge, rewards, community, connections).
 */

import type { SupportedLocale, LocalizedString } from '@numinia/domain';
import type { FichaOwnRow, FichaRelation, FichaFamily } from '@numinia/domain';
import type { WorldCard } from './world-index';
import type { Community } from './communities';

/** World ficha — a Ficha tailored for worlds, with all required fields. */
export interface WorldFicha {
  readonly family: FichaFamily;
  readonly type: string;
  readonly status: string;
  readonly id: string;
  readonly uid?: string | undefined;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly summary: string;
  readonly version: string;
  readonly updated: string;
  readonly licence: {
    readonly spdx: string;
    readonly holder: string;
    readonly permission: 'verified' | 'pending';
  };
  readonly authorship: string;
  readonly owner: string;
  readonly digitalSourceType: 'human' | 'ai-assisted' | 'ai-generated';
  readonly epistemic: string;
  readonly pragmatic: string;
  readonly audience: readonly string[];
  readonly file?: undefined;
  readonly relations: readonly FichaRelation[];
  readonly ownRows: readonly FichaOwnRow[];
  readonly previewKind:
    '3d' | 'image' | 'audio' | 'video' | 'document' | 'schema' | 'retrato' | 'none';
}

/** Build localized string from a single value. */
function localized(value: string): LocalizedString {
  return { es: value, en: value, ja: value, ko: value, 'pt-br': value };
}

/** World-specific labels for the ficha. */
export interface WorldFichaLabels {
  /** Type label for worlds. */
  readonly typeLabel: string;
  /** Summary phrase for the world. */
  readonly summary: string;
  /** "Who may enter" label. */
  readonly enters: string;
  /** "Who keeps it" label. */
  readonly keeper: string;
  /** "Inside now" label. */
  readonly inside: string;
  /** "Machine" label. */
  readonly machine: string;
  /** "Machine runs on" with {machine} placeholder. */
  readonly runsOn: string;
  /** "Capacity" label. */
  readonly capacity: string;
  /** State labels. */
  readonly states: {
    readonly on: string;
    readonly off: string;
    readonly works: string;
  };
  /** City badge label. */
  readonly cityBadge: string;
  /** Unknown value. */
  readonly unknown: string;
  /** Pragmatic: what you can do in this world. */
  readonly whatYouCanDo: string;
  /** Epistemic: what you learn from this world. */
  readonly whatYouLearn: string;
}

/** Build a Ficha from a world card. */
export function worldToFicha(
  card: WorldCard,
  community: Community | undefined,
  machine: { readonly name: string } | null,
  labels: WorldFichaLabels,
  locale: SupportedLocale,
): WorldFicha {
  // Build own rows specific to worlds
  const ownRows: FichaOwnRow[] = [];

  // Inside now
  if (card.inside !== null) {
    ownRows.push({
      label: localized(labels.inside),
      value: String(card.inside),
    });
  }

  // Who keeps it (community)
  if (community) {
    ownRows.push({
      label: localized(labels.keeper),
      value: community.name,
    });
  }

  // Machine
  if (machine) {
    ownRows.push({
      label: localized(labels.machine),
      value: labels.runsOn.replace('{machine}', machine.name),
    });
  }

  // State description
  const stateLabel = card.state ? labels.states[card.state] : labels.unknown;

  // Build relations (community as a relation)
  const relations: FichaRelation[] = [];
  if (community) {
    relations.push({
      verb: 'belongs-to',
      items: [
        {
          id: community.id,
          name: community.name,
          type: 'community',
          href: `/${locale === 'en' ? '' : locale + '/'}communities/${community.id}/`,
        },
      ],
    });
  }

  return {
    family: 'places',
    type: 'world',
    status: stateLabel,
    id: card.id,
    uid: undefined,
    name: card.name,
    aliases: [],
    summary: labels.summary,
    version: '',
    updated: new Date().toISOString(),
    licence: {
      spdx: 'Proprietary',
      holder: community?.name ?? '',
      permission: 'pending',
    },
    authorship: community?.name ?? '',
    owner: community?.name ?? '',
    digitalSourceType: 'human',
    epistemic: labels.whatYouLearn,
    pragmatic: labels.whatYouCanDo,
    audience: [],
    file: undefined,
    relations,
    ownRows,
    previewKind: '3d',
  };
}

/** Check if a world is "on" (running and accessible). */
export function isWorldOn(card: WorldCard): boolean {
  return card.state === 'on';
}

/** Get the reason a world is off or not accessible. */
export function offReason(
  card: WorldCard,
  labels: { readonly off: string; readonly works: string; readonly unknown: string },
): string | null {
  if (card.state === 'on') return null;
  if (card.state === 'off') return labels.off;
  if (card.state === 'works') return labels.works;
  return labels.unknown;
}
