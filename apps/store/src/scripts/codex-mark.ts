/**
 * The Codex bookmark: where the reader left off, kept in this browser only.
 * One mark for the whole book, with the key and the shape the book's own
 * reader (`codex-reader.ts`) has always used.
 */
export interface Bookmark {
  readonly version: 1;
  readonly chapterSlug: string;
  readonly blockId: string;
  readonly updatedAt: string;
}

const MARK_KEY = 'numinia-codex-marca';

export function readBookmark(): Bookmark | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(MARK_KEY) ?? 'null') as Bookmark | null;
    if (
      parsed?.version === 1 &&
      typeof parsed.chapterSlug === 'string' &&
      typeof parsed.blockId === 'string'
    ) {
      return parsed;
    }
  } catch {
    /* an unreadable bookmark is no bookmark */
  }
  return null;
}

function topVisibleAnchor(): string {
  const blocks = document.querySelectorAll<HTMLElement>('.cuerpo [id]');
  // At the very bottom the last block is the one being read (24px slack).
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 24) {
    return blocks[blocks.length - 1]?.id ?? '';
  }
  for (const block of blocks) {
    if (block.getBoundingClientRect().bottom > 90) return block.id;
  }
  return '';
}

/** Sets the mark here, or removes it when this chapter already holds it. */
export function toggleBookmark(chapterSlug: string): void {
  try {
    if (readBookmark()?.chapterSlug === chapterSlug) {
      localStorage.removeItem(MARK_KEY);
      return;
    }
    const mark: Bookmark = {
      version: 1,
      chapterSlug,
      blockId: topVisibleAnchor(),
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(MARK_KEY, JSON.stringify(mark));
  } catch {
    /* storage denied: the mark simply does not stick */
  }
}
