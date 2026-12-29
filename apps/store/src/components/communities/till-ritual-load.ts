/**
 * What the page of a till encounter needs, read before anything is drawn: a
 * status set by a component comes too late to reach the answer. 404 when the
 * till says it has no such encounter (or its community is not published);
 * 503 when the till gave no answer, so the page says «unavailable» and does
 * not claim the encounter is not there. The five routes ask here.
 */

import type { DeskRitual } from '../../lib/accounts';
import type { Community } from '../../lib/communities';
import { lookUpRitual } from '../../lib/rituals-till';
import { communityDesk, requestCommunities } from './catalogue';

export type TillRitualLoad =
  | { readonly status: 404 }
  | { readonly status: 503 }
  | { readonly status: 200; readonly row: DeskRitual; readonly community: Community };

export async function loadTillRitual(id: string, request: Request): Promise<TillRitualLoad> {
  const desk = communityDesk();
  const looked = await lookUpRitual(desk, id);
  if (desk === null || looked.state === 'unreachable') return { status: 503 };
  if (looked.state === 'missing') return { status: 404 };
  const now = await requestCommunities(request);
  if (!now.ok) return { status: 503 };
  const community = now.communities.find((entry) => entry.id === looked.ritual.communityId);
  if (community === undefined) return { status: 404 };
  return { status: 200, row: looked.ritual, community };
}
