/**
 * Creating a community (2026-12-09) in the browser: what the house's room
 * «Comunidades» and the invitation's landing page ask the store's routes, read
 * back strictly, and decide to show. Pure: the fetch comes in, nothing here
 * touches the DOM. The server-side doors (lib/community-invitation-doors.ts)
 * stay out of the bundle.
 */

import { readInvitationToken } from './community-invitations';

export const INVITATION_API = '/api/invitation';
export const ADMIN_INVITATION_API = '/api/admin/community-invitation';
export const STAND_IN_API = '/api/admin/community-stand-in';
/** The landing page of a link, the same in every language. */
export const INVITATION_PATH = '/invitacion/';

const JSON_HEADERS = { accept: 'application/json', 'content-type': 'application/json' };

type Fetch = typeof fetch;

export type InvitationState = 'open' | 'accepted' | 'revoked' | 'expired';

/** An invitation as the house reads it: never a token, never a wallet. */
export interface InvitationView {
  readonly id: string;
  readonly communityId: string;
  readonly email: string | null;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly state: InvitationState;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isState = (value: unknown): value is InvitationState =>
  value === 'open' || value === 'accepted' || value === 'revoked' || value === 'expired';

/** One invitation as the store answers it, or null when the shape is not that. */
export function readInvitationView(value: unknown): InvitationView | null {
  if (!isRecord(value)) return null;
  const { id, communityId, email, createdAt, expiresAt, state } = value;
  if (typeof id !== 'string' || typeof communityId !== 'string') return null;
  if (email !== null && typeof email !== 'string') return null;
  if (typeof createdAt !== 'string' || typeof expiresAt !== 'string' || !isState(state)) {
    return null;
  }
  return { id, communityId, email, createdAt, expiresAt, state };
}

/** The link to hand over: this site's landing page (its path, in the person's language) with the token. */
export function invitationLink(origin: string, path: string, token: string): string {
  return `${origin}${path}?t=${encodeURIComponent(token)}`;
}

/** The day an invitation runs out, in the visitor's zone and language. */
export function untilDate(instant: string, locale: string, timeZone?: string): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'long',
    ...(timeZone === undefined ? {} : { timeZone }),
  }).format(date);
}

// ---- The landing page ------------------------------------------------------

export type Accepted =
  | { readonly ok: true; readonly communityId: string; readonly accountId: string }
  | { readonly ok: false; readonly why: 'signed-out' | 'closed' | 'other' };

/** POST the acceptance. `closed`: the link was used, withdrawn or ran out meanwhile, or the community has an owner. */
export async function acceptLink(fetchFn: Fetch, token: string): Promise<Accepted> {
  try {
    const response = await fetchFn(INVITATION_API, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ token }),
    });
    if (response.status === 401) return { ok: false, why: 'signed-out' };
    if (response.status === 409 || response.status === 404) return { ok: false, why: 'closed' };
    const json: unknown = await response.json().catch(() => null);
    const found = response.ok && isRecord(json) ? json : {};
    const { communityId, accountId } = found;
    return typeof communityId === 'string' && typeof accountId === 'string'
      ? { ok: true, communityId, accountId }
      : { ok: false, why: 'other' };
  } catch {
    return { ok: false, why: 'other' };
  }
}

// ---- The house's room ------------------------------------------------------

export type Invited =
  | { readonly ok: true; readonly invitation: InvitationView; readonly token: string }
  /** `open`: the community has an invitation open already. */
  | { readonly ok: false; readonly why: 'open' | 'owned' | 'email' | 'other' };

/** POST an invitation; the token is in this answer only. */
export async function inviteOwner(
  fetchFn: Fetch,
  community: string,
  name: string,
  email: string,
): Promise<Invited> {
  try {
    const typed = email.trim();
    const response = await fetchFn(ADMIN_INVITATION_API, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ community, name, ...(typed === '' ? {} : { email: typed }) }),
    });
    const json: unknown = await response.json().catch(() => null);
    if (response.ok && isRecord(json)) {
      const invitation = readInvitationView(json['invitation']);
      const token = readInvitationToken(json['token']);
      if (invitation !== null && token !== undefined) return { ok: true, invitation, token };
      return { ok: false, why: 'other' };
    }
    const problems = isRecord(json) && Array.isArray(json['problems']) ? json['problems'] : [];
    const said = (word: string): boolean =>
      problems.some((p) => typeof p === 'string' && p.includes(word));
    if (said('open invitation')) return { ok: false, why: 'open' };
    if (said('has an owner')) return { ok: false, why: 'owned' };
    if (response.status === 400) return { ok: false, why: 'email' };
    return { ok: false, why: 'other' };
  } catch {
    return { ok: false, why: 'other' };
  }
}

/** GET a community's invitations, newest first; null when the store could not say. */
export async function loadInvitations(
  fetchFn: Fetch,
  community: string,
): Promise<InvitationView[] | null> {
  try {
    const response = await fetchFn(
      `${ADMIN_INVITATION_API}?community=${encodeURIComponent(community)}`,
      {
        headers: { accept: 'application/json' },
      },
    );
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok || !isRecord(json) || !Array.isArray(json['invitations'])) return null;
    const views = json['invitations'].map(readInvitationView);
    return views.every((view): view is InvitationView => view !== null) ? views : null;
  } catch {
    return null;
  }
}

/** The invitation still open, if the list holds one. */
export function openOne(list: readonly InvitationView[]): InvitationView | undefined {
  return list.find((invitation) => invitation.state === 'open');
}

/** DELETE: withdraw an open invitation. */
export async function revokeInvitation(fetchFn: Fetch, id: string): Promise<boolean> {
  try {
    const response = await fetchFn(ADMIN_INVITATION_API, {
      method: 'DELETE',
      headers: JSON_HEADERS,
      body: JSON.stringify({ id }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** An Oracle the house may name, by the name they published. */
export interface OracleChoice {
  readonly wallet: string;
  readonly name: string;
  readonly you: boolean;
}

/** GET the Oracles, the one asking first; null when the store could not say. */
export async function loadOracles(fetchFn: Fetch): Promise<OracleChoice[] | null> {
  try {
    const response = await fetchFn(STAND_IN_API, { headers: { accept: 'application/json' } });
    const json: unknown = await response.json().catch(() => null);
    if (!response.ok || !isRecord(json) || !Array.isArray(json['oracles'])) return null;
    const choices = json['oracles'].map((one: unknown): OracleChoice | null =>
      isRecord(one) &&
      typeof one['wallet'] === 'string' &&
      typeof one['name'] === 'string' &&
      typeof one['you'] === 'boolean'
        ? { wallet: one['wallet'], name: one['name'], you: one['you'] }
        : null,
    );
    return choices.every((choice): choice is OracleChoice => choice !== null) ? choices : null;
  } catch {
    return null;
  }
}

/** POST: name an Oracle as the owner for the time being. */
export async function appointOracle(
  fetchFn: Fetch,
  community: string,
  name: string,
  wallet: string,
): Promise<boolean> {
  try {
    const response = await fetchFn(STAND_IN_API, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ community, name, wallet }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
