/**
 * The descriptions the communities keep for their worlds (D-124): the
 * `worlds/<id>/description.md` of each community's archive repository, read
 * from the dev server's copy (`.lore/archive-repo/<community>/files/…`, which
 * a save also writes) or the snapshot in fixtures/archive-repo/. Only those
 * files are bundled — never the whole archive, which is the prerendered
 * pages' (repo-source.ts) — so the Worker that serves a world's page carries
 * a few kilobytes of descriptions, as of its build.
 *
 * The same choice of files as the rest of the archive reader: the snapshot
 * alone under DATA_SOURCE=fixture, unless CODEX_SOURCE=lore asks for the fetched.
 */
import { archiveFixtureForced } from '../../lib/community-archive';
import {
  descriptionsFrom,
  pickDescription,
  type WorldDescription,
} from '../../lib/world-description';

const REAL = descriptionsFrom(
  import.meta.glob('../../../.lore/archive-repo/*/files/worlds/*/description.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>,
);
const FIXTURE = descriptionsFrom(
  import.meta.glob('../../../fixtures/archive-repo/*/files/worlds/*/description.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>,
);

/** The description `community` keeps for `world`, or null while it keeps none. */
export function worldDescription(community: string, world: string): WorldDescription | null {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  const forced = archiveFixtureForced({
    DATA_SOURCE: process.env.DATA_SOURCE,
    CODEX_SOURCE: process.env.CODEX_SOURCE,
  });
  return pickDescription(community, world, forced, REAL, FIXTURE);
}
