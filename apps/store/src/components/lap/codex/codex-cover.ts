/**
 * What the Codex cover shows for an address: the filters the old list took
 * (`?filter=`, `?q=`) still choose chapters, identities or terms.
 */
import { IDENTITY_FAMILIES } from './identidades';

export const COVER_KINDS = ['chapter', 'identity', 'term'] as const;
export const COVER_ACCESS = ['open', 'account'] as const;

export interface CoverView {
  readonly active: ReadonlySet<string>;
  readonly chapters: boolean;
  readonly identities: boolean;
  readonly terms: boolean;
}

export function coverView(params: URLSearchParams): CoverView {
  const active = new Set(params.getAll('filter').flatMap((value) => value.split(',')));
  const chosen = (ids: readonly string[]): boolean => ids.some((id) => active.has(id));
  const kind = chosen(COVER_KINDS);
  const access = chosen(COVER_ACCESS);
  const family = chosen(IDENTITY_FAMILIES);
  return {
    active,
    chapters: !family && (!kind || active.has('chapter')),
    identities: !access && (!kind || active.has('identity')),
    // Terms are the glossary's job: listed here only when an address asks for them.
    terms: !access && !family && (active.has('term') || (!kind && params.has('q'))),
  };
}

/** The same initial the glossary page groups its terms by. */
export function letterOf(term: string): string {
  return (
    term
      .normalize('NFD')
      .replace(/[^\p{L}\p{N}]|\p{M}/gu, '')
      .charAt(0)
      .toUpperCase() || '#'
  );
}
