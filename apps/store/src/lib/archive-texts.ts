/**
 * The texts of the archives the platform reads, loaded one at a time. Kept
 * apart from lib/archive-reader.ts on purpose: only the prerendered archive
 * pages import this file, so the texts end up in the build's prerender and
 * never in the Worker that serves the rest of the site.
 */
import {
  forcedNow,
  archiveReader,
  treesFrom,
  withTexts,
  type ArchiveReader,
} from './archive-reader';

const realTexts = import.meta.glob('../../.lore/archive-reader/*/{docs,views}/**/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;
const fixtureTexts = import.meta.glob('../../fixtures/archive-reader/*/{docs,views}/**/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

const REAL = treesFrom({}, realTexts);
const FIXTURE = treesFrom({}, fixtureTexts);

/** The community's archive reader with its texts, or null when it keeps none. */
export function archiveReaderWithTexts(community: string): ArchiveReader | null {
  const reader = archiveReader(community);
  return reader === null ? null : withTexts(reader, community, forcedNow(), REAL, FIXTURE);
}
