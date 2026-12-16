/**
 * Ritual Ficha — converts a Ritual to the Ficha domain type.
 *
 * Maps ritual/encounter data to the universal data sheet structure for
 * consistent third-level display. Family: Activities & Events; Type: Encounter.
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
import type { Ritual, Community } from './communities';
import { pick, pickList, whenLong, spanDays, worldOf } from './communities';
import { AGORA_PLAZA } from '@numinia/domain';

/** Labels for ritual-specific i18n (from RITUAL_FICHA_UI). */
export interface RitualFichaLabels {
  readonly typeEncounter: string;
  readonly statusUpcoming: string;
  readonly statusHeld: string;
  readonly statusCancelled: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly duration: string;
  readonly dayOne: string;
  readonly dayMany: string;
  readonly location: string;
  readonly mode: string;
  readonly modeInPerson: string;
  readonly modeOnline: string;
  readonly modeMixed: string;
  readonly programme: string;
  readonly organizedBy: string;
  readonly occursIn: string;
  readonly ofTheCity: string;
}

/** Convert a Ritual to a Ficha for display. */
export function ritualToFicha(
  ritual: Ritual,
  community: Community,
  locale: SupportedLocale,
  labels: RitualFichaLabels,
  cancelled?: boolean,
): Ficha {
  const commons = { href: AGORA_PLAZA.worldUrl, name: AGORA_PLAZA.name[locale] };
  const world = worldOf(community, commons, locale, ritual);
  const days = spanDays(ritual);

  // Map status
  let status = labels.statusUpcoming;
  if (cancelled) {
    status = labels.statusCancelled;
  } else if (ritual.status === 'held') {
    status = labels.statusHeld;
  }

  // Map mode
  let modeValue = '';
  if (ritual.mode) {
    switch (ritual.mode) {
      case 'in-person':
        modeValue = labels.modeInPerson;
        break;
      case 'online':
        modeValue = labels.modeOnline;
        break;
      case 'mixed':
        modeValue = labels.modeMixed;
        break;
    }
  }

  // Build own rows specific to rituals
  const ownRows: FichaOwnRow[] = [];

  // When
  ownRows.push({
    label: { es: 'Cuándo', en: 'When', ja: 'いつ', ko: '언제', 'pt-br': 'Quando' },
    value: whenLong(ritual, locale),
  });

  // Duration
  ownRows.push({
    label: { es: 'Duración', en: 'Duration', ja: '期間', ko: '기간', 'pt-br': 'Duração' },
    value: days === 1 ? labels.dayOne : labels.dayMany.replace('{n}', String(days)),
  });

  // Where
  ownRows.push({
    label: { es: 'Dónde', en: 'Where', ja: 'どこ', ko: '어디', 'pt-br': 'Onde' },
    value: pick(ritual.where, locale),
  });

  // Mode
  if (modeValue) {
    ownRows.push({
      label: { es: 'Modalidad', en: 'Mode', ja: 'モード', ko: '방식', 'pt-br': 'Modalidade' },
      value: modeValue,
    });
  }

  // City event marker
  if (ritual.city) {
    ownRows.push({
      label: { es: 'Tipo', en: 'Type', ja: 'タイプ', ko: '타입', 'pt-br': 'Tipo' },
      value: labels.ofTheCity,
    });
  }

  // Programme (if exists)
  if (ritual.programme) {
    const programmeLines = pickList(ritual.programme, locale);
    ownRows.push({
      label: {
        es: 'Programa',
        en: 'Programme',
        ja: 'プログラム',
        ko: '프로그램',
        'pt-br': 'Programa',
      },
      value: programmeLines.join(' · '),
    });
  }

  // Build relations
  const relations: FichaRelation[] = [];

  // Organizes relation (inverse: organized by community)
  relations.push({
    verb: 'organizes',
    items: [
      {
        id: community.id,
        name: community.name,
        type: 'community',
        href: `/communities/${community.id}/`,
      },
    ],
  });

  // Occurs in relation (world)
  if (world) {
    relations.push({
      verb: 'occurs-in',
      items: [
        {
          id: world.worldId ?? 'unknown',
          name: world.name,
          type: 'world',
          href: world.href,
        },
      ],
    });
  }

  const permission: LicencePermission = 'verified';
  const digitalSourceType: DigitalSourceType = 'human';
  const previewKind: FichaPreviewKind = ritual.image ? 'image' : 'schema';

  return {
    family: 'activities-events',
    type: labels.typeEncounter,
    status,
    id: ritual.id,
    name: pick(ritual.title, locale),
    aliases: [],
    summary: `${whenLong(ritual, locale)} · ${pick(ritual.where, locale)}`,
    version: '1.0.0',
    updated: new Date().toISOString(),
    licence: {
      spdx: 'CC-BY-4.0',
      holder: community.name,
      permission,
    },
    authorship: community.name,
    owner: community.name,
    digitalSourceType,
    epistemic: ritual.note ? pick(ritual.note, locale) : '',
    pragmatic: pick(ritual.where, locale),
    audience: [],
    relations,
    ownRows,
    previewKind,
  };
}

/** Format ritual start date for large preview display. */
export function ritualDateLarge(
  ritual: Ritual,
  locale: SupportedLocale,
): {
  readonly day: string;
  readonly month: string;
  readonly year: string;
} {
  const date = new Date(ritual.allDay ? `${ritual.start}T00:00:00Z` : ritual.start);
  const localeMap: Record<SupportedLocale, string> = {
    es: 'es-ES',
    en: 'en-GB',
    ja: 'ja-JP',
    ko: 'ko-KR',
    'pt-br': 'pt-BR',
  };
  const tag = localeMap[locale];
  return {
    day: date.toLocaleDateString(tag, { day: 'numeric', timeZone: 'UTC' }),
    month: date.toLocaleDateString(tag, { month: 'short', timeZone: 'UTC' }).replace('.', ''),
    year: date.toLocaleDateString(tag, { year: 'numeric', timeZone: 'UTC' }),
  };
}

/** Check if ritual is in the past (held or ended). */
export function isPastRitual(ritual: Ritual): boolean {
  return ritual.status === 'held';
}

/** Get the action label for the ritual (Join/RSVP). */
export function ritualActionLabel(
  ritual: Ritual,
  cancelled: boolean,
  labels: { readonly join: string; readonly held: string; readonly cancelled: string },
): string | undefined {
  if (cancelled) return labels.cancelled;
  if (ritual.status === 'held') return labels.held;
  return labels.join;
}
