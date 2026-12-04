/**
 * Which communities keep an archive that is a repository of the forge, without
 * its texts (only each repository's `source.json` is read): for the pages that
 * only need to know there is one, as the community's cover does to open it.
 * The texts are repo-source.ts's, which only the archive's own pages import.
 */
import { archiveFixtureForced } from '../../lib/community-archive';
import { repoCommunities, repoTreesFrom } from '../../lib/archive-repo-page';

const real = import.meta.glob('../../../.lore/archive-repo/*/source.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;
const fixture = import.meta.glob('../../../fixtures/archive-repo/*/source.json', {
  import: 'default',
  eager: true,
}) as Record<string, unknown>;

/** One placeholder file per community: enough for `repoTreesFrom` to list it, no text read. */
function listed(sources: Record<string, unknown>) {
  const texts: Record<string, string> = {};
  for (const key of Object.keys(sources)) {
    texts[key.replace(/source\.json$/, 'files/listed.md')] = '';
  }
  return repoTreesFrom(sources, texts);
}

const REAL = listed(real);
const FIXTURE = listed(fixture);

/** The communities whose archive is a repository of the forge, by id. */
export function repoArchiveIds(): readonly string[] {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  return repoCommunities(
    archiveFixtureForced({
      DATA_SOURCE: process.env.DATA_SOURCE,
      CODEX_SOURCE: process.env.CODEX_SOURCE,
    }),
    REAL,
    FIXTURE,
  );
}
