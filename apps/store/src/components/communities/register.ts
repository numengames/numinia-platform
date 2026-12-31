/**
 * The register as the pages read it: every file under
 * src/content/communities/ parsed at build time, once. A bad file throws
 * here with its name, and the build stops — never a half page.
 *
 * Only the pure model lives in lib/communities.ts (unit-tested to 100 %);
 * this module is what feeds it.
 */

import {
  byName,
  byStart,
  idFromPath,
  parseCommunity,
  parseRitual,
  published,
  readEach,
  settle,
  showPreparedLocally,
  withAnniversaries,
  type Community,
  type Ritual,
} from '../../lib/communities';
import { goneAccounts } from '../../lib/community-accounts';
import { logEvent } from '../../lib/telemetry';

interface MarkdownModule {
  readonly frontmatter: unknown;
}

const communityModules = import.meta.glob<MarkdownModule>('../../content/communities/*.md', {
  eager: true,
});
const ritualModules = import.meta.glob<MarkdownModule>('../../content/communities/rituals/*.md', {
  eager: true,
});

/**
 * A platform downloaded for one community (a home: «Tessera» on its own machine) carries
 * the whole platform and only that community: PUBLIC_SOLO_COMMUNITY names it. Unset, the
 * city's register as ever.
 */
export const SOLO_COMMUNITY: string | null =
  (import.meta.env['PUBLIC_SOLO_COMMUNITY'] as string | undefined)?.trim() || null;

const skipped = (problem: string): void =>
  logEvent({ level: 'error', kind: 'community-register', action: 'skip', message: problem });

const deletedModules = import.meta.glob<unknown>('../../content/communities/deleted.json', {
  eager: true,
  import: 'default',
});

// A build stops on a bad file; the server a community is founded on (development) leaves it out.
const strict = !import.meta.env.DEV;

/** Every community on file, the founder first, then by name — prepared ones included. */
export const REGISTER: readonly Community[] = showPreparedLocally(
  [
    ...readEach(
      Object.entries(communityModules).filter(
        ([path]) => SOLO_COMMUNITY === null || idFromPath(path) === SOLO_COMMUNITY,
      ),
      ([path, module]) => parseCommunity(idFromPath(path), module.frontmatter),
      strict,
      skipped,
    ),
  ].sort(byName),
  import.meta.env['PUBLIC_LOCAL_SHOW_PREPARED'] as string | undefined,
);

/** The communities the site shows. */
export const COMMUNITIES: readonly Community[] = published(REGISTER);
/**
 * The ids deleted from the register before closing existed (`deleted.json`; nothing writes it any
 * more, D-131), as till accounts the lists no longer show. They count as already erased: the lists
 * merge them with the till's closures (community-closure-door.ts `closedAccounts`).
 */
export const LEGACY_GONE_ACCOUNTS: Promise<ReadonlySet<string>> = goneAccounts(
  Object.values(deletedModules)[0],
  REGISTER,
);

const knownIds = new Set(REGISTER.map((community) => community.id));
const publishedIds = new Set(COMMUNITIES.map((community) => community.id));

/** The rituals of the published communities on file, by date, as their files say. */
const FILED: readonly Ritual[] = readEach(
  Object.entries(ritualModules),
  ([path, module]) => {
    const ritual = parseRitual(idFromPath(path), module.frontmatter);
    if (SOLO_COMMUNITY !== null && ritual.community !== SOLO_COMMUNITY) return null;
    if (!knownIds.has(ritual.community)) {
      throw new Error(`rituals/${ritual.id}.md: no community "${ritual.community}" on file`);
    }
    return ritual;
  },
  strict,
  skipped,
)
  .filter((ritual): ritual is Ritual => ritual !== null && publishedIds.has(ritual.community))
  .sort(byStart);

/**
 * The rituals as they stand now: an upcoming one whose end has passed counts
 * as held (lib/communities settle). Read the clock here, at render, never at
 * module scope: the Cloudflare prerender runs inside a Worker, where a clock
 * read while the module loads is the Unix epoch, so nothing ever settled.
 * These are the city's: a community's anniversary is here only when it
 * publishes it to the city (`anniversary: city`).
 */
export function rituals(
  now: Date = new Date(),
  communities: readonly Community[] = COMMUNITIES,
): readonly Ritual[] {
  return settle(withAnniversaries(filedOf(communities), communities, 'city'), now);
}

/**
 * What the communities' own surfaces show (their page, their calendar and its
 * .ics, their panel, each encounter's page): the city's rituals plus every
 * anniversary of theirs (D-142).
 */
export function communityRituals(
  now: Date = new Date(),
  communities: readonly Community[] = COMMUNITIES,
): readonly Ritual[] {
  return settle(withAnniversaries(filedOf(communities), communities, 'own'), now);
}

function filedOf(communities: readonly Community[]): readonly Ritual[] {
  const allowed = new Set(communities.map(({ id }) => id));
  return FILED.filter((ritual) => allowed.has(ritual.community));
}

export function communityOf(id: string, among: readonly Community[] = COMMUNITIES): Community {
  const community = among.find((entry) => entry.id === id);
  if (!community) throw new Error(`no published community "${id}"`);
  return community;
}
