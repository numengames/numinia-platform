/**
 * Community Ficha — converts a Community to the Ficha domain type.
 *
 * Maps community data to the universal data sheet structure for consistent
 * third-level display. Family: Agents; Type: Community.
 */

import type { SupportedLocale } from '@numinia/domain';
import type {
  Ficha,
  FichaRelation,
  FichaOwnRow,
  LicencePermission,
  DigitalSourceType,
  FichaPreviewKind,
} from '@numinia/domain';
import type { Community, Ritual } from './communities';
import { pick, placesLine, ritualsOf, upcoming, held, worldOf } from './communities';
import { AGORA_PLAZA } from '@numinia/domain';

/** Labels for community-specific i18n (from COMMUNITY_FICHA_UI). */
export interface CommunityFichaLabels {
  readonly typeCommunity: string;
  readonly typeFestival: string;
  readonly typeConference: string;
  readonly typeAssociation: string;
  readonly statusFounder: string;
  readonly statusOpened: string;
  readonly upcomingEncounters: string;
  readonly heldEncounters: string;
  readonly places: string;
  readonly homeWorld: string;
  readonly homeInProgress: string;
  readonly homeToOpen: string;
  readonly operator: string;
  readonly none: string;
}

/** Convert a Community to a Ficha for display. */
export function communityToFicha(
  community: Community,
  rituals: readonly Ritual[],
  locale: SupportedLocale,
  labels: CommunityFichaLabels,
): Ficha {
  const ownRituals = ritualsOf(community.id, rituals);
  const upcomingCount = upcoming(ownRituals).length;
  const heldCount = held(ownRituals).length;
  const commons = { href: AGORA_PLAZA.worldUrl, name: AGORA_PLAZA.name[locale] };
  const world = worldOf(community, commons, locale);
  const kind = pick(community.kind, 'en').toLowerCase();

  // Determine type label based on kind
  let typeLabel = labels.typeCommunity;
  if (kind.includes('festival')) {
    typeLabel = labels.typeFestival;
  } else if (kind.includes('conference')) {
    typeLabel = labels.typeConference;
  } else if (kind.includes('association') || kind.includes('fundación')) {
    typeLabel = labels.typeAssociation;
  }

  // Build own rows specific to communities
  const ownRows: FichaOwnRow[] = [];

  // Places
  ownRows.push({
    label: { es: 'Lugares', en: 'Places', ja: '場所', ko: '장소', 'pt-br': 'Lugares' },
    value: placesLine(community.places, locale),
  });

  // Upcoming encounters
  ownRows.push({
    label: {
      es: 'Próximos encuentros',
      en: 'Upcoming encounters',
      ja: '今後のミーティング',
      ko: '다가오는 만남',
      'pt-br': 'Próximos encontros',
    },
    value: String(upcomingCount),
  });

  // Held encounters
  ownRows.push({
    label: {
      es: 'Encuentros celebrados',
      en: 'Held encounters',
      ja: '開催済みミーティング',
      ko: '개최된 만남',
      'pt-br': 'Encontros realizados',
    },
    value: String(heldCount),
  });

  // Home world
  if (world) {
    ownRows.push({
      label: { es: 'Sede', en: 'Home', ja: 'ホーム', ko: '홈', 'pt-br': 'Sede' },
      value: world.name,
    });
  } else if (community.homeInProgress) {
    ownRows.push({
      label: { es: 'Sede', en: 'Home', ja: 'ホーム', ko: '홈', 'pt-br': 'Sede' },
      value: labels.homeInProgress,
    });
  }

  // Operator
  if (community.operator) {
    ownRows.push({
      label: {
        es: 'Operador',
        en: 'Operator',
        ja: 'オペレーター',
        ko: '운영자',
        'pt-br': 'Operador',
      },
      value: community.operator,
    });
  }

  // Build relations
  const relations: FichaRelation[] = [];

  // Hosts relation (world)
  if (world) {
    relations.push({
      verb: 'hosts',
      items: [
        {
          id: community.sede?.world ?? 'commons',
          name: world.name,
          type: 'world',
          href: world.href,
        },
      ],
    });
  }

  // Organizes relation (rituals)
  const upcomingRituals = upcoming(ownRituals);
  if (upcomingRituals.length > 0) {
    relations.push({
      verb: 'organizes',
      items: upcomingRituals.slice(0, 5).map((ritual) => ({
        id: ritual.id,
        name: pick(ritual.title, locale),
        type: 'ritual',
        href: `/rituals/${ritual.id}/`,
      })),
    });
  }

  // Map status
  const status = community.state === 'founder' ? labels.statusFounder : labels.statusOpened;

  const permission: LicencePermission = 'verified';
  const digitalSourceType: DigitalSourceType = 'human';
  const previewKind: FichaPreviewKind = community.image ? 'image' : 'retrato';

  return {
    family: 'agents',
    type: typeLabel,
    status,
    id: community.id,
    name: community.name,
    aliases: [],
    summary: pick(community.summary, locale),
    version: '1.0.0',
    updated: new Date().toISOString(),
    licence: {
      spdx: 'CC-BY-4.0',
      holder: community.operator ?? 'Community',
      permission,
    },
    authorship: community.operator ?? community.name,
    owner: community.name,
    digitalSourceType,
    epistemic: community.does ? pick(community.does, locale) : '',
    pragmatic: pick(community.summary, locale),
    audience: [],
    relations,
    ownRows,
    previewKind,
  };
}

/** Extract the community kind label for the type chip. */
export function communityTypeLabel(community: Community, locale: SupportedLocale): string {
  return pick(community.kind, locale);
}

/** Check if a community has a home world. */
export function hasHomeWorld(community: Community): boolean {
  return community.sede !== undefined || community.state === 'founder';
}
