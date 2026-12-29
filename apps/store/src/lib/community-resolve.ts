/**
 * Which communities are public right now: the compiled register with the
 * till's cards over it, those born on the site included, less the closed
 * ones. A route served on demand asks here instead of the register alone.
 */

import type { AccountDesk } from './accounts';
import { published, type Community } from './communities';
import { cardsOf, mergeRegister } from './community-cards';
import { readClosures } from './community-closure-door';
import { logEvent } from './telemetry';
import { answer, type Log } from './worlds-homes';

export type MergedRead =
  | {
      readonly ok: true;
      readonly communities: readonly Community[];
      /** Filed as in preparation and not closed: never for a public answer. */
      readonly preparing?: readonly Community[];
    }
  | { readonly ok: false; readonly response: Response };

/**
 * The published communities. No till, or one older than the cards, has no
 * card to apply: the register alone. A read that fails lists nothing and
 * brings the response to send instead.
 */
export async function mergedCommunities(
  desk: AccountDesk | null,
  register: readonly Community[],
  log: Log = logEvent,
): Promise<MergedRead> {
  const prepared = register.filter(({ visibility }) => visibility === 'house');
  const alone: MergedRead = {
    ok: true,
    communities: published(register),
    ...(prepared.length === 0 ? {} : { preparing: prepared }),
  };
  if (desk === null) return alone;
  const filed = await cardsOf(desk, true, log);
  if (!filed.ok) return filed.response.status === 503 ? alone : filed;
  const shown = await cardsOf(desk, false, log);
  if (!shown.ok) return shown;
  const open = new Set(shown.cards.map((card) => card.communityId));
  // A card the public read leaves out (hidden, or its community closed) withdraws its community.
  const cards = filed.cards.map((card) => ({ ...card, published: open.has(card.communityId) }));
  // A community of the register can be closed without ever having had a card.
  const closures = await readClosures(desk, false, log);
  // A till older than closing has closed nothing.
  if (!closures.ok && closures.status !== 503) {
    return { ok: false, response: answer({ error: 'till-failed' }, 502) };
  }
  const closed = new Set(
    (closures.ok ? closures.value : [])
      .filter((closure) => closure.state !== 'restored')
      .map((closure) => closure.communityId),
  );
  const communities = published(mergeRegister(register, cards)).filter(({ id }) => !closed.has(id));
  const shownIds = new Set(communities.map(({ id }) => id));
  const preparing = register.filter(
    ({ id, visibility }) => visibility === 'house' && !shownIds.has(id) && !closed.has(id),
  );
  return { ok: true, communities, ...(preparing.length === 0 ? {} : { preparing }) };
}

/**
 * What the routes of a community answer about, for this session: the published ones, and to the
 * house alone also those filed as in preparation. Anyone else gets the published list.
 */
export function listedFor(
  asker: { readonly house: boolean } | null,
  read: Extract<MergedRead, { readonly ok: true }>,
): readonly Community[] {
  return asker?.house === true
    ? [...read.communities, ...(read.preparing ?? [])]
    : read.communities;
}
