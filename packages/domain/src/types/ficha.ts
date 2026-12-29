/**
 * Ficha — Universal Data Sheet model for displaying any registered entity.
 *
 * The ficha is the third-level detail view in Numinia's information
 * architecture: list → card → ficha. It represents any entity from the eight
 * families defined in CATALOGO-DE-COSAS.md, following the identity model from
 * MODELO-IDENTIDAD-SUMA.md.
 *
 * Fields follow the three rings of the Summa header (STD-004):
 * - Ring 1: identity (id, type, status, version, updated, licence)
 * - Ring 2: origin and relations (authorship, owner, digitalSourceType)
 * - Ring 3: extensions (epistemic, pragmatic, audience, file, relations)
 *
 * The `Persona` helper strips holder/permission/authorship/digitalSourceType
 * for person entities, per PRI-004 and STD-035.
 */

import type { LocalizedString } from './i18n.js';

/** The eight families that classify every entity in Numinia. */
export const FICHA_FAMILIES = [
  'agents',
  'places',
  'objects',
  'media-documents',
  'pieces-software',
  'activities-events',
  'money',
  'concepts',
] as const;
export type FichaFamily = (typeof FICHA_FAMILIES)[number];

/** Verbs that link one entity to others in a directed relation. */
export const FICHA_RELATION_VERBS = [
  'part-of',
  'used-in',
  'uses',
  'derived-from',
  'belongs-to',
  'contains',
  'works-for',
  'lives-in',
  'signs',
  'covers',
  'supersedes',
  'hosts',
  'occurs-in',
  'organizes',
  'paid-to',
  'justified-by',
] as const;
export type FichaRelationVerb = (typeof FICHA_RELATION_VERBS)[number];

/** How the digital asset was produced (IPTC-derived, per STD-026). */
export const DIGITAL_SOURCE_TYPES = ['human', 'ai-assisted', 'ai-generated'] as const;
export type DigitalSourceType = (typeof DIGITAL_SOURCE_TYPES)[number];

/** Whether the licence permission has been verified against the original. */
export const LICENCE_PERMISSIONS = ['verified', 'pending'] as const;
export type LicencePermission = (typeof LICENCE_PERMISSIONS)[number];

/** Kind of preview to render in the ficha header. */
export const FICHA_PREVIEW_KINDS = [
  '3d',
  'image',
  'audio',
  'video',
  'document',
  'schema',
  'retrato',
  'none',
] as const;
export type FichaPreviewKind = (typeof FICHA_PREVIEW_KINDS)[number];

/** Licence block: SPDX identifier, holder, and verification status. */
export interface FichaLicence {
  /** SPDX licence identifier (e.g. 'CC0-1.0', 'MIT', 'AGPL-3.0-only'). */
  readonly spdx: string;
  /** Rights holder name. */
  readonly holder: string;
  /** Whether the permission has been verified against the original. */
  readonly permission: LicencePermission;
}

/** File location block: path, git ref, and optional checksum. */
export interface FichaFile {
  /** Path within the repository. */
  readonly path: string;
  /** Git ref (commit SHA or tag) pinning the version. */
  readonly ref: string;
  /** SHA-256 checksum of the file contents, when measured. */
  readonly sha256?: string;
}

/** A related item within a relation group. */
export interface FichaRelatedItem {
  /** Identifier of the related entity. */
  readonly id: string;
  /** Display name of the related entity. */
  readonly name: string;
  /** Type of the related entity. */
  readonly type: string;
  /** URL to the related entity's ficha. */
  readonly href?: string | undefined;
}

/** A group of related entities under a verb. */
export interface FichaRelation {
  /** The relation verb. */
  readonly verb: FichaRelationVerb;
  /** Items related by this verb. */
  readonly items: readonly FichaRelatedItem[];
}

/** A custom data row for type-specific fields. */
export interface FichaOwnRow {
  /** Row label (localized). */
  readonly label: LocalizedString;
  /** Row value (may contain markup). */
  readonly value: string;
}

/**
 * The universal data sheet for any registered entity.
 *
 * Empty arrays and undefined optionals mean "not applicable" — they are not
 * rendered. The ficha never invents data: if a field has no source, it is
 * omitted.
 */
export interface Ficha {
  // --- Ring 1: Identity ---

  /** Family classification (one of eight). */
  readonly family: FichaFamily;
  /** Entity type (open vocabulary, e.g. 'agent', 'world', 'standard'). */
  readonly type: string;
  /** Document status (e.g. 'draft', 'active', 'withdrawn'). */
  readonly status: string;
  /** Registered identifier (e.g. 'STD-004', 'ndg-019d4075-...'). */
  readonly id: string;
  /** Universal identifier (reserved, may be empty string per STD-004). */
  readonly uid?: string;
  /** Display name. */
  readonly name: string;
  /** Alternative names or aliases. */
  readonly aliases: readonly string[];
  /** Summary phrase (7–14 words). */
  readonly summary: string;
  /** Semantic version without 'v' prefix. */
  readonly version: string;
  /** Last update timestamp (RFC 3339 with timezone). */
  readonly updated: string;
  /** Licence information. */
  readonly licence: FichaLicence;

  // --- Ring 2: Origin ---

  /** Who wrote or created the content. */
  readonly authorship: string;
  /** Who is currently responsible. */
  readonly owner: string;
  /** How the digital content was produced. */
  readonly digitalSourceType: DigitalSourceType;

  // --- Ring 3: Extensions ---

  /** What the reader learns (epistemic value). */
  readonly epistemic: string;
  /** What the reader can do with this (pragmatic value). */
  readonly pragmatic: string;
  /** Target audiences. */
  readonly audience: readonly string[];
  /** File location, when backed by a repository file. */
  readonly file?: FichaFile;
  /** Relations to other entities, grouped by verb. */
  readonly relations: readonly FichaRelation[];
  /** Type-specific data rows. */
  readonly ownRows: readonly FichaOwnRow[];
  /** Kind of preview for the header. */
  readonly previewKind: FichaPreviewKind;
}

/** Licence block for persons: only the SPDX identifier (no holder/permission). */
export interface FichaLicencePersona {
  /** SPDX licence identifier. */
  readonly spdx: string;
}

/**
 * A person's ficha without holder/permission/authorship/digitalSourceType.
 *
 * Per PRI-004 role structure and STD-035 personal data, person entities
 * do not expose these fields in their public sheet.
 */
export interface FichaPersona extends Omit<Ficha, 'authorship' | 'digitalSourceType' | 'licence'> {
  readonly licence: FichaLicencePersona;
}
