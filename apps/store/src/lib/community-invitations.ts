/**
 * Creating a community (2026-12-09), the store's words and readers: an
 * invitation by which a person from outside becomes the owner of a community
 * an Oracle prepared. The till holds the real rules (apps/till
 * lib/community-invitations.ts); this is its twin for the fixture desk and
 * for the routes and the screen that read the same answers — the words of
 * each refusal, how a token, an id and an email are read, how a token is
 * drawn and hashed. Pure: no desk, no database.
 */

/** An invitation is good for this many days — the till's. */
export const INVITATION_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** An email is a note of whom the link is for: never verified, so only its shape is read. */
export const EMAIL_MAX = 254;

const INVITATION_ID = /^inv_[0-9a-f]{32}$/;
// 32 random bytes in base64url, no padding: 43 characters.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

/** The till's words for each refusal (apps/till lib/community-invitations.ts INVITATION_PROBLEMS). */
export const INVITATION_PROBLEMS = {
  email: `email must be an address of ${EMAIL_MAX} characters at most, or null`,
  token: 'token must be an invitation token',
  invitationId: 'id must be an invitation id',
  notHouse: 'only the house invites someone to run a community',
  hasOwner: 'that community has an owner already',
  openInvitation: 'that community has an open invitation: revoke it to invite again',
  noSuchInvitation: 'no such invitation',
  notOpen: 'that invitation is not open: it was accepted, revoked or has expired',
  noOrganization: 'the organization of that community is not open: the house opens it with a name',
} as const;

/** A token as the link carries it (43 base64url characters), or undefined. */
export function readInvitationToken(value: unknown): string | undefined {
  return typeof value === 'string' && TOKEN.test(value) ? value : undefined;
}

/** An invitation id as the till writes it (`inv_` and 32 hex), or undefined. */
export function readInvitationId(value: unknown): string | undefined {
  return typeof value === 'string' && INVITATION_ID.test(value) ? value : undefined;
}

/**
 * The email: null when nothing was sent (undefined, null or blank), the
 * trimmed address when it has the shape `x@y` within 254 characters and no
 * control character, undefined otherwise.
 */
export function readInvitationEmail(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || CONTROL.test(value)) return undefined;
  const email = value.trim();
  if (email.length === 0) return null;
  return email.length <= EMAIL_MAX && EMAIL.test(email) ? email : undefined;
}

/** A new invitation's id from a counter: `inv_` and 32 hex (the fixture's, which draws none). */
export function invitationIdOf(n: number): string {
  return `inv_${n.toString(16).padStart(32, '0')}`;
}

/** A new token: 32 random bytes, base64url without padding (43 characters). */
export function newInvitationToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

/** The SHA-256 of a token in lowercase hex: all the till keeps of it. */
export async function hashInvitationToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The last moment an invitation made at `now` can be accepted, exclusive. */
export function invitationExpiresAt(now: Date): string {
  return new Date(now.getTime() + INVITATION_DAYS * DAY_MS).toISOString();
}
