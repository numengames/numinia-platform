/**
 * Ficha validator — Zod schemas for the universal data sheet.
 *
 * All schemas are strict (no extra keys). Parse functions return a read result
 * with either `ok: true` and the value, or `ok: false` and an array of problem
 * strings, following the domain's error-as-value pattern.
 */

import { z } from 'zod';
import {
  FICHA_FAMILIES,
  FICHA_RELATION_VERBS,
  DIGITAL_SOURCE_TYPES,
  LICENCE_PERMISSIONS,
  FICHA_PREVIEW_KINDS,
  type Ficha,
  type FichaPersona,
  type FichaLicence,
  type FichaLicencePersona,
  type FichaFile,
  type FichaRelation,
  type FichaOwnRow,
  type FichaRelatedItem,
} from '../types/ficha.js';
import { SUPPORTED_LOCALES } from '../types/i18n.js';

/** Read result: either success with value, or failure with problems. */
export type FichaRead<T> = { ok: true; value: T } | { ok: false; problems: string[] };

// --- Helpers ---

/** Non-empty trimmed string with max length. */
const text = (max: number) =>
  z
    .string()
    .transform((v) => v.trim())
    .pipe(z.string().min(1, 'must not be blank').max(max, `must be at most ${max} characters`));

/** RFC 3339 date-time string. */
const rfc3339 = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/, 'must be RFC 3339 format');

/** SemVer without 'v' prefix. */
const semver = z.string().regex(/^\d+\.\d+\.\d+/, 'must be SemVer format');

/** Localized string with all five locales required. */
const localizedString = z.strictObject(
  Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l, z.string().min(1)])) as Record<
    (typeof SUPPORTED_LOCALES)[number],
    z.ZodString
  >,
);

// --- Sub-schemas ---

const licenceSchema = z.strictObject({
  spdx: text(100),
  holder: text(500),
  permission: z.enum(LICENCE_PERMISSIONS),
});

const licencePersonaSchema = z.strictObject({
  spdx: text(100),
});

const fileSchema = z.strictObject({
  path: text(1000),
  ref: text(100),
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/, 'must be 64 hex characters')
    .optional(),
});

const relatedItemSchema = z.strictObject({
  id: text(500),
  name: text(500),
  type: text(100),
  href: text(2000),
});

const relationSchema = z.strictObject({
  verb: z.enum(FICHA_RELATION_VERBS),
  items: z.array(relatedItemSchema).min(1),
});

const ownRowSchema = z.strictObject({
  label: localizedString,
  value: z.string(),
});

// --- Main schemas ---

const fichaSchema = z.strictObject({
  // Ring 1
  family: z.enum(FICHA_FAMILIES),
  type: text(100),
  status: text(50),
  id: text(500),
  uid: text(500).optional(),
  name: text(500),
  aliases: z.array(text(500)),
  summary: text(500),
  version: semver,
  updated: rfc3339,
  licence: licenceSchema,
  // Ring 2
  authorship: text(500),
  owner: text(500),
  digitalSourceType: z.enum(DIGITAL_SOURCE_TYPES),
  // Ring 3
  epistemic: text(2000),
  pragmatic: text(2000),
  audience: z.array(text(200)),
  file: fileSchema.optional(),
  relations: z.array(relationSchema),
  ownRows: z.array(ownRowSchema),
  previewKind: z.enum(FICHA_PREVIEW_KINDS),
});

const fichaPersonaSchema = z.strictObject({
  // Ring 1
  family: z.enum(FICHA_FAMILIES),
  type: text(100),
  status: text(50),
  id: text(500),
  uid: text(500).optional(),
  name: text(500),
  aliases: z.array(text(500)),
  summary: text(500),
  version: semver,
  updated: rfc3339,
  licence: licencePersonaSchema,
  // Ring 2 (stripped)
  owner: text(500),
  // Ring 3
  epistemic: text(2000),
  pragmatic: text(2000),
  audience: z.array(text(200)),
  file: fileSchema.optional(),
  relations: z.array(relationSchema),
  ownRows: z.array(ownRowSchema),
  previewKind: z.enum(FICHA_PREVIEW_KINDS),
});

// --- Problem extraction ---

function problemsOf(error: z.ZodError): string[] {
  const lines = error.issues.map((issue) => {
    const path = issue.path.map(String).join('.');
    return path === '' ? issue.message : `${path}: ${issue.message}`;
  });
  return [...new Set(lines)];
}

function read<T>(schema: z.ZodType, value: unknown): FichaRead<T> {
  const parsed = schema.safeParse(value);
  return parsed.success
    ? { ok: true, value: parsed.data as T }
    : { ok: false, problems: problemsOf(parsed.error) };
}

// --- Public API ---

/** Parse a full ficha. */
export function parseFicha(value: unknown): FichaRead<Ficha> {
  return read<Ficha>(fichaSchema, value);
}

/** Parse a person's ficha (no holder/permission/authorship/digitalSourceType). */
export function parseFichaPersona(value: unknown): FichaRead<FichaPersona> {
  return read<FichaPersona>(fichaPersonaSchema, value);
}

/** Parse a licence block. */
export function parseFichaLicence(value: unknown): FichaRead<FichaLicence> {
  return read<FichaLicence>(licenceSchema, value);
}

/** Parse a file location block. */
export function parseFichaFile(value: unknown): FichaRead<FichaFile> {
  return read<FichaFile>(fileSchema, value);
}

/** Parse a relation group. */
export function parseFichaRelation(value: unknown): FichaRead<FichaRelation> {
  return read<FichaRelation>(relationSchema, value);
}

/** Parse an own-row entry. */
export function parseFichaOwnRow(value: unknown): FichaRead<FichaOwnRow> {
  return read<FichaOwnRow>(ownRowSchema, value);
}

/** Parse a related item. */
export function parseFichaRelatedItem(value: unknown): FichaRead<FichaRelatedItem> {
  return read<FichaRelatedItem>(relatedItemSchema, value);
}

/**
 * Transform a full ficha into a person's ficha by stripping
 * holder/permission/authorship/digitalSourceType.
 *
 * This is the "Persona" helper specified in the brief.
 */
export function fichaToPersona(ficha: Ficha): FichaPersona {
  const { authorship: _a, digitalSourceType: _d, licence, ...rest } = ficha;
  const personaLicence: FichaLicencePersona = { spdx: licence.spdx };
  return { ...rest, licence: personaLicence };
}
