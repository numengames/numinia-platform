/** What every reading page of the Codex shares: the book's chapter list and its licence. */
import { CODEX_UI } from '../../../i18n/codex';
import { loadCodex, type CodexLang } from '../../../lib/codex/source';

/** The glossary is an annex of the book, read at its own address. */
export const GLOSSARY_SLUG = 'glosario';

/** The SPDX name of the lore's dedication (numinia-archive lore/codex/legal.md). */
export const LORE_LICENSE = 'CC0-1.0';

export function codexContents(
  prefix: string,
  lang: CodexLang,
): readonly { readonly title: string; readonly href: string }[] {
  const home = `${prefix}/lap/codex/`;
  return [
    ...loadCodex(lang).chapters.map((chapter) => ({
      title: chapter.title,
      href: `${home}${chapter.slug}/`,
    })),
    { title: CODEX_UI[lang].glossary.name, href: `${home}${GLOSSARY_SLUG}/` },
  ];
}
