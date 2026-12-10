/**
 * The taxonomies a world's profile names its values from (`content/world-taxonomies.yaml`):
 * the kinds of world and of experience, the genres, the mechanic families, how many play,
 * how the experience is laid out, and how hard it is.
 *
 * They are PROVISIONAL and they are data: the team has still to define them, so the file
 * can add, rename or retire a value without a change to the site. This module only reads
 * and checks the file and answers «what does this id say in this locale?». It is pure: the
 * text of the file comes from components/mundos/world-profiles.ts.
 *
 * Fail closed: a file that is not YAML, or does not have the shape below, is no taxonomy at
 * all (null). A profile's value whose id the taxonomy does not have is dropped by the
 * callers, never shown as the raw id.
 */

import type { SupportedLocale } from '@numinia/domain';
import { parse } from 'yaml';
import { z } from 'zod';

/** The taxonomies whose entries are `{ id, label }`. */
export type TaxonomyName =
  | 'worldTypes'
  | 'experienceTypes'
  | 'genres'
  | 'mechanicFamilies'
  | 'playModes'
  | 'structures'
  | 'difficultyDimensions';

/** A stable identifier: lowercase letters and digits, words joined by single underscores. */
export const TAXONOMY_ID = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

const text = z.string().trim().min(1).max(80);

/** A label: Spanish and English are required, the other locales read English when absent. */
const labelSchema = z.object({
  es: text,
  en: text,
  ja: text.optional(),
  ko: text.optional(),
  'pt-br': text.optional(),
});
export type TaxonomyLabel = z.infer<typeof labelSchema>;

const entrySchema = z.object({ id: z.string().regex(TAXONOMY_ID), label: labelSchema });
const levelSchema = z.object({
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  label: labelSchema,
});

const unique = (entries: readonly { readonly id: string }[]): boolean =>
  new Set(entries.map((entry) => entry.id)).size === entries.length;
const entries = z.array(entrySchema).refine(unique, 'an id appears twice');

const schema = z.object({
  version: z.number().int().positive(),
  status: z.enum(['provisional', 'validated']),
  worldTypes: entries,
  experienceTypes: entries,
  genres: entries,
  mechanicFamilies: entries,
  playModes: entries,
  structures: entries,
  difficultyDimensions: entries,
  difficultyLevels: z
    .array(levelSchema)
    .refine(
      (levels) => new Set(levels.map((entry) => entry.level)).size === levels.length,
      'a grade appears twice',
    ),
});

export type WorldTaxonomies = z.infer<typeof schema>;

/** The file's text → the taxonomies, or null when it is not YAML or does not have the shape. */
export function parseWorldTaxonomies(raw: string): WorldTaxonomies | null {
  let data: unknown;
  try {
    data = parse(raw);
  } catch {
    return null;
  }
  const checked = schema.safeParse(data);
  return checked.success ? checked.data : null;
}

/** A label in a locale: its own, or English when the locale has none. */
export function labelIn(label: TaxonomyLabel, locale: SupportedLocale): string {
  return label[locale] ?? label.en;
}

/** What `id` says in `locale`, or null when the taxonomy has no such id. */
export function taxonomyLabel(
  taxonomies: WorldTaxonomies,
  name: TaxonomyName,
  id: string,
  locale: SupportedLocale,
): string | null {
  const found = taxonomies[name].find((entry) => entry.id === id);
  return found === undefined ? null : labelIn(found.label, locale);
}

/** What the grade says in `locale`, or null when the taxonomy has no label for it. */
export function difficultyLabel(
  taxonomies: WorldTaxonomies,
  level: number,
  locale: SupportedLocale,
): string | null {
  const found = taxonomies.difficultyLevels.find((entry) => entry.level === level);
  return found === undefined ? null : labelIn(found.label, locale);
}

/** An id with its label. */
export interface Labelled {
  readonly id: string;
  readonly label: string;
}

/**
 * The ids a profile names, with their labels, in the profile's order: each id once, and an id
 * the taxonomy does not have dropped.
 */
export function labelled(
  taxonomies: WorldTaxonomies,
  name: TaxonomyName,
  ids: readonly string[],
  locale: SupportedLocale,
): readonly Labelled[] {
  const out: Labelled[] = [];
  for (const id of ids) {
    const label = taxonomyLabel(taxonomies, name, id, locale);
    if (label !== null && !out.some((entry) => entry.id === id)) out.push({ id, label });
  }
  return out;
}
