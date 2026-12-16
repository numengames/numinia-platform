/**
 * Ficha helpers — rendering logic for the universal data sheet.
 *
 * The ficha displays any entity from the eight families: agents, places,
 * objects, media/documents, pieces/software, activities/events, money,
 * concepts. It draws its structure from the Ficha domain type and the
 * localized constants in @numinia/domain.
 */

import type { SupportedLocale, LocalizedString } from '@numinia/domain';
import type {
  Ficha,
  FichaPersona,
  FichaFamily,
  FichaRelationVerb,
  FichaRelation,
  FichaOwnRow,
  DigitalSourceType,
} from '@numinia/domain';
import { FICHA_FAMILY_DEFS, FICHA_RELATION_VERB_DEFS } from '@numinia/domain';

/** Pick the best locale from a LocalizedString, falling back through en to any available. */
export function pickLocale(localized: LocalizedString, locale: SupportedLocale): string {
  const value = localized[locale];
  if (value && value.length > 0) return value;

  const en = localized.en;
  if (en && en.length > 0) return en;

  // Find first non-empty value
  for (const v of Object.values(localized)) {
    if (v && v.length > 0) return v;
  }

  return '';
}

/** Get the localized family name. */
export function familyName(family: FichaFamily, locale: SupportedLocale): string {
  const def = FICHA_FAMILY_DEFS.find((f) => f.id === family);
  return def ? pickLocale(def.name, locale) : family;
}

/** Get the localized relation verb name. */
export function relationVerbName(verb: FichaRelationVerb, locale: SupportedLocale): string {
  const def = FICHA_RELATION_VERB_DEFS.find((v) => v.id === verb);
  return def ? pickLocale(def.name, locale) : verb;
}

/** Check if a ficha is for a person (strips sensitive fields). */
export function isPersona(ficha: Ficha | FichaPersona): ficha is FichaPersona {
  return (
    ficha.family === 'agents' &&
    !('authorship' in ficha && typeof (ficha as Ficha).authorship === 'string')
  );
}

/** Common data rows for the Ficha's data section (non-person entities). */
export interface CommonDataRow {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  /** Badge style: 'verified', 'pending', 'human', 'ai-assisted', 'ai-generated'. */
  readonly badge?: string | undefined;
}

/** Build common data rows from a Ficha for display. */
export function buildCommonRows(
  ficha: Ficha | FichaPersona,
  locale: SupportedLocale,
  labels: {
    identifier: string;
    alsoKnown: string;
    version: string;
    updated: string;
    licence: string;
    holder: string;
    permission: string;
    permissionVerified: string;
    permissionPending: string;
    authorship: string;
    owner: string;
    digitalSource: string;
    digitalSourceHuman: string;
    digitalSourceAiAssisted: string;
    digitalSourceAiGenerated: string;
  },
): readonly CommonDataRow[] {
  const rows: CommonDataRow[] = [];
  const persona = isPersona(ficha);

  // Always show identifier
  rows.push({ key: 'id', label: labels.identifier, value: ficha.id });

  // Aliases
  if (ficha.aliases.length > 0) {
    rows.push({ key: 'aliases', label: labels.alsoKnown, value: ficha.aliases.join(', ') });
  }

  // Version
  if (ficha.version) {
    rows.push({ key: 'version', label: labels.version, value: ficha.version });
  }

  // Updated
  if (ficha.updated) {
    rows.push({ key: 'updated', label: labels.updated, value: formatDate(ficha.updated, locale) });
  }

  // Licence
  rows.push({ key: 'licence', label: labels.licence, value: ficha.licence.spdx });

  // For non-persons: holder, permission, authorship, digitalSourceType
  if (!persona) {
    const full = ficha as Ficha;

    // Holder
    if (full.licence.holder) {
      rows.push({ key: 'holder', label: labels.holder, value: full.licence.holder });
    }

    // Permission
    rows.push({
      key: 'permission',
      label: labels.permission,
      value:
        full.licence.permission === 'verified'
          ? labels.permissionVerified
          : labels.permissionPending,
      badge: full.licence.permission === 'verified' ? 'verified' : 'pending',
    });

    // Authorship
    if (full.authorship) {
      rows.push({ key: 'authorship', label: labels.authorship, value: full.authorship });
    }

    // Owner
    if (full.owner) {
      rows.push({ key: 'owner', label: labels.owner, value: full.owner });
    }

    // Digital source type
    rows.push({
      key: 'digitalSource',
      label: labels.digitalSource,
      value: digitalSourceLabel(full.digitalSourceType, labels),
      badge: full.digitalSourceType,
    });
  } else {
    // For persons, still show owner if present
    if (ficha.owner) {
      rows.push({ key: 'owner', label: labels.owner, value: ficha.owner });
    }
  }

  return rows;
}

/** Get label for digital source type. */
function digitalSourceLabel(
  type: DigitalSourceType,
  labels: {
    digitalSourceHuman: string;
    digitalSourceAiAssisted: string;
    digitalSourceAiGenerated: string;
  },
): string {
  switch (type) {
    case 'human':
      return labels.digitalSourceHuman;
    case 'ai-assisted':
      return labels.digitalSourceAiAssisted;
    case 'ai-generated':
      return labels.digitalSourceAiGenerated;
  }
}

/** Format a date string for display. */
export function formatDate(dateStr: string, locale: SupportedLocale): string {
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    const localeMap: Record<SupportedLocale, string> = {
      es: 'es-ES',
      en: 'en-GB',
      ja: 'ja-JP',
      ko: 'ko-KR',
      'pt-br': 'pt-BR',
    };
    return date.toLocaleDateString(localeMap[locale], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

/** Build own data rows from a Ficha's ownRows. */
export function buildOwnRows(
  ownRows: readonly FichaOwnRow[],
  locale: SupportedLocale,
): readonly CommonDataRow[] {
  return ownRows.map((row) => ({
    key: pickLocale(row.label, locale).toLowerCase().replace(/\s+/g, '-'),
    label: pickLocale(row.label, locale),
    value: row.value,
  }));
}

/** Count words in a string (for phrase validation: 7-14 words). */
export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

/** Truncate identifier for display (show first and last parts). */
export function truncateId(id: string, maxLength = 24): string {
  if (id.length <= maxLength) return id;
  const prefix = id.slice(0, 11);
  const suffix = id.slice(-8);
  return `${prefix}…${suffix}`;
}

/** Build the file fingerprint display (sha256 shortened). */
export function formatFingerprint(sha256: string | undefined): string | undefined {
  if (!sha256) return undefined;
  // Show first 7 characters like git commit hashes
  return sha256.slice(0, 7);
}

/** Group relations by verb for display. */
export function groupRelations(
  relations: readonly FichaRelation[],
  locale: SupportedLocale,
): readonly { verb: FichaRelationVerb; verbLabel: string; items: FichaRelation['items'] }[] {
  return relations
    .filter((r) => r.items.length > 0)
    .map((r) => ({
      verb: r.verb,
      verbLabel: relationVerbName(r.verb, locale),
      items: r.items,
    }));
}

/** Check if a ficha has any epistemic content. */
export function hasEpistemic(ficha: Ficha | FichaPersona): boolean {
  return ficha.epistemic.length > 0;
}

/** Check if a ficha has any pragmatic content. */
export function hasPragmatic(ficha: Ficha | FichaPersona): boolean {
  return ficha.pragmatic.length > 0 || ficha.audience.length > 0;
}

/** Check if a ficha has any relations. */
export function hasRelations(ficha: Ficha | FichaPersona): boolean {
  return ficha.relations.some((r) => r.items.length > 0);
}

/** Check if a ficha has a file reference. */
export function hasFile(ficha: Ficha | FichaPersona): boolean {
  return ficha.file !== undefined;
}

/** Check if any fields are empty (for conditional rendering). */
export function isEmpty(value: string | readonly unknown[] | undefined): boolean {
  if (value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  return value.length === 0;
}
