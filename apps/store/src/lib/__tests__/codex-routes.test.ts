/**
 * What one Codex address reads: a chapter of either edition, an identity, the glossary, or nothing.
 */
import { describe, expect, it } from 'vitest';
import { IDENTITIES } from '../../components/lap/codex/identidades';
import { resolveCodexPage } from '../codex/routes';
import { loadCodex } from '../codex/source';

const chapters = loadCodex('es').chapters;

describe('resolveCodexPage', () => {
  it('reads a chapter by its slug', () => {
    const slug = chapters[0]!.slug;
    expect(resolveCodexPage(slug, '/es', 'es')).toEqual({ kind: 'chapter', slug });
  });

  it('keeps the old numbered addresses, for good', () => {
    const second = chapters.find((chapter) => chapter.number === 2)!;
    expect(resolveCodexPage('capitulo-2', '/es', 'es')).toEqual({
      kind: 'redirect',
      to: `/es/lap/codex/${second.slug}/`,
      permanent: true,
    });
  });

  it('reads every identity, and no identity takes the address of a chapter', () => {
    const slugs = new Set(chapters.map((chapter) => chapter.slug));
    expect(new Set(IDENTITIES.map((entry) => entry.id)).size).toBe(IDENTITIES.length);
    for (const { id } of IDENTITIES) {
      expect(resolveCodexPage(id, '', 'en')).toEqual({ kind: 'identity', id });
      expect(slugs.has(id)).toBe(false);
    }
  });

  it('ties an identity only to identities that exist', () => {
    const known = new Set(IDENTITIES.map((entry) => entry.id));
    for (const { gives, related } of IDENTITIES) {
      for (const id of [...gives, ...related]) expect(known.has(id), id).toBe(true);
    }
  });

  it('leads the pages folded into the list there, for now and with their filter on', () => {
    expect(resolveCodexPage('identities', '', 'en')).toEqual({
      kind: 'redirect',
      to: '/lap/codex/?filter=identity',
      permanent: false,
    });
  });

  it('reads the glossary on its own page, and no chapter or identity takes its address', () => {
    expect(resolveCodexPage('glosario', '/es', 'es')).toEqual({ kind: 'glossary' });
    expect(resolveCodexPage('glosario', '', 'en')).toEqual({ kind: 'glossary' });
    expect(chapters.some((chapter) => chapter.slug === 'glosario')).toBe(false);
    expect(IDENTITIES.some((identity) => identity.id === 'glosario')).toBe(false);
  });

  it('says so when there is nothing at that address', () => {
    expect(resolveCodexPage('no-such-page', '/es', 'es')).toEqual({ kind: 'missing' });
  });
});
