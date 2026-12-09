/**
 * The profiles the communities keep for their worlds: the `worlds/<id>/profile.yaml` of each
 * community's archive repository, read exactly like the descriptions beside them
 * (./world-descriptions.ts): from the dev server's copy
 * (`.lore/archive-repo/<community>/files/…`) or the snapshot in fixtures/archive-repo/, which
 * alone is read under DATA_SOURCE=fixture unless CODEX_SOURCE=lore asks for the fetched. Only
 * those files are bundled, never the whole archive.
 *
 * It also holds the taxonomies a profile names its values from (content/world-taxonomies.yaml).
 */
import taxonomiesText from '../../content/world-taxonomies.yaml?raw';
import { archiveFixtureForced } from '../../lib/community-archive';
import { pickProfile, profilesFrom, type WorldProfile } from '../../lib/world-profile';
import { parseWorldTaxonomies, type WorldTaxonomies } from '../../lib/world-taxonomies';

const REAL = profilesFrom(
  import.meta.glob('../../../.lore/archive-repo/*/files/worlds/*/profile.yaml', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>,
);
const FIXTURE = profilesFrom(
  import.meta.glob('../../../fixtures/archive-repo/*/files/worlds/*/profile.yaml', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>,
);
const TAXONOMIES = parseWorldTaxonomies(taxonomiesText);

/** The profile `community` keeps for `world`, or null while it keeps none (or one that does not hold). */
export function worldProfile(community: string, world: string): WorldProfile | null {
  // Direct property reads on purpose (see src/lib/env.ts): bundlers replace them.
  const forced = archiveFixtureForced({
    DATA_SOURCE: process.env.DATA_SOURCE,
    CODEX_SOURCE: process.env.CODEX_SOURCE,
  });
  return pickProfile(community, world, forced, REAL, FIXTURE);
}

/** The provisional taxonomies, or null when the file does not hold: a profile then shows no taxonomy value. */
export function worldTaxonomies(): WorldTaxonomies | null {
  return TAXONOMIES;
}
