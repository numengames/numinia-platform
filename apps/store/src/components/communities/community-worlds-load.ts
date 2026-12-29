/**
 * What the public «Mundos» page of a community needs, read on the server: the community from
 * the register — or one the house published from the site (house community cards,
 * 2026-12-01) — and the city's index of worlds, which says each world's state, who is inside
 * and its picture. The page is the same in every locale; this is the one place the five
 * routes ask. A community that is not public is a 404, the same answer as for its rules.
 */

import { AGORA_PLAZA } from '@numinia/domain';
import { accountsFrom } from '../../lib/accounts-source';
import { readBornCommunity } from '../../lib/community-cards';
import { readCommunityId } from '../../lib/community-teams';
import { communityWorldCard, markPagelessWorlds, otherWorldCards } from '../../lib/community-world';
import { withLocalCover } from '../../lib/local-cover';
import { localHref } from '../../lib/local-worlds';
import { runtimeBinding, runtimeEnv } from '../../lib/runtime-env';
import { pick, type Community } from '../../lib/communities';
import type { WorldCard } from '../../lib/world-index';
import type { Asker } from '../../lib/accounts';
import { fleetWorlds } from '../../pages/api/mundos/_fleet';
import { loadWorldIndexFor } from '../mundos/world-index-data';
import { COMMUNITIES, REGISTER } from './register';

export type CommunityWorldsLoad =
  | { readonly status: 404 }
  | {
      readonly status: 200;
      readonly community: Community;
      /** The community's own world (its home), or null while it has none. */
      readonly card: WorldCard | null;
      /** Its other worlds, after its home, in the register's order (often none). */
      readonly others: readonly WorldCard[];
      readonly cache: string;
    };

/** The index is kept 30 s per instance; the page is as fresh as that. */
const CACHE = 'public, max-age=30';

export async function loadCommunityWorlds(
  id: string | undefined,
  locale = 'en',
  /** Who is looking: a private world shows only to its community's people and the house. */
  asker: Asker | null = null,
): Promise<CommunityWorldsLoad> {
  const communityId = readCommunityId(id);
  if (communityId === undefined) return { status: 404 };
  let community: Community | undefined = COMMUNITIES.find(
    (candidate) => candidate.id === communityId,
  );
  if (community === undefined) {
    const desk = accountsFrom({
      binding: runtimeBinding('TILL_ACCOUNTS'),
      dataSource: process.env.DATA_SOURCE,
    });
    const born = await readBornCommunity(desk, REGISTER, communityId);
    if (born.status !== 200) return { status: 404 };
    community = born.community;
  }
  const index = await loadWorldIndexFor(asker);
  // Where its home is entered when the index does not list the world: the register's
  // address (as this install serves it), or the plaza for the founder.
  const sedeHref =
    community.sede !== undefined
      ? localHref(community.sede.href, runtimeEnv())
      : community.state === 'founder'
        ? AGORA_PLAZA.worldUrl
        : null;
  const listed = index.ok ? index.cards : [];
  const others = (community.worlds ?? []).flatMap((other) =>
    other.world === undefined
      ? []
      : [
          {
            world: other.world,
            name: other.name === undefined ? undefined : pick(other.name, locale),
            href: localHref(other.href, runtimeEnv()),
          },
        ],
  );
  // A world served on this machine wears the picture it serves itself (lib/local-cover.ts), not its community's.
  // A private world hidden from whoever looks is not drawn from the register either.
  const found = communityWorldCard(community, listed, sedeHref);
  const home = found !== null && index.hidden.has(found.id) ? null : found;
  const rest = otherWorldCards(community, others, listed).filter((c) => !index.hidden.has(c.id));
  // Which of them have a page to link to: a world only the register names has none.
  const marked = await markPagelessWorlds(
    home === null ? rest : [home, ...rest],
    listed,
    async () => (await fleetWorlds()).ids,
  );
  // Every world the index places in this community, also those its register entry does not name.
  const placed = listed.filter(
    (c) => c.community.id === community.id && !marked.some((known) => known.id === c.id),
  );
  const cards = await Promise.all([...marked, ...placed].map((c) => withLocalCover(c)));
  return {
    status: 200,
    community,
    card: home === null ? null : (cards[0] ?? null),
    others: home === null ? cards : cards.slice(1),
    // A private world among the city's: the page differs by who looks, so no shared cache keeps it.
    cache: index.personal || asker !== null ? 'private, no-store' : CACHE,
  };
}
