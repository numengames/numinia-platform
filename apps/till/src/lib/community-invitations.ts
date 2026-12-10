/**
 * Creating a community (2026-12-09), the pure part: the invitation by which a
 * person from outside becomes the owner of a community an Oracle prepared.
 * What an invitation is, how its token is drawn and hashed (the till keeps
 * only the hash), the state it is in at a given moment, and how its fields
 * are read from what numinia.com sends, as untrusted. A malformed field is a
 * problem in words, never a throw. Pure — no database.
 */

/** An invitation is good for this many days. */
export const INVITATION_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export type InvitationState = 'open' | 'accepted' | 'revoked' | 'expired';

/** An email is a note of whom the link is for: never verified, so only its shape is read. */
export const EMAIL_MAX = 254;

const INVITATION_ID = /^inv_[0-9a-f]{32}$/;
// 32 random bytes in base64url, no padding: 43 characters.
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
// C0 and C1 control characters, as a published name refuses them.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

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

/** An invitation as the till answers it: never the token, which only the invitation's creation shows. */
export interface Invitation {
  readonly id: string;
  readonly communityId: string;
  readonly email: string | null;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly acceptedBy: string | null;
  readonly acceptedAt: string | null;
  readonly revokedAt: string | null;
  readonly state: InvitationState;
}

/** What anyone holding the link may read of it. */
export interface InvitationPreview {
  readonly communityId: string;
  readonly communityName: string;
  readonly expiresAt: string;
  readonly state: InvitationState;
}

/** A new invitation's id: random, `inv_` and 32 hex. */
export function invitationId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `inv_${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/** A new token: 32 random bytes, base64url without padding (43 characters). */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

/** The SHA-256 of a token in lowercase hex: all the till keeps of it. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The last moment an invitation made at `now` can be accepted, exclusive. */
export function invitationExpiry(now: Date): string {
  return new Date(now.getTime() + INVITATION_DAYS * DAY_MS).toISOString();
}

/**
 * Where an invitation stands at `now` (an ISO instant): accepted and revoked
 * are final and come first; an open one is expired from its `expiresAt` on.
 */
export function invitationState(
  invitation: {
    readonly acceptedAt: string | null;
    readonly revokedAt: string | null;
    readonly expiresAt: string;
  },
  now: string,
): InvitationState {
  if (invitation.acceptedAt !== null) return 'accepted';
  if (invitation.revokedAt !== null) return 'revoked';
  return invitation.expiresAt > now ? 'open' : 'expired';
}

/** A token as the link carries it (43 base64url characters), or undefined. */
export function readToken(value: unknown): string | undefined {
  return typeof value === 'string' && TOKEN.test(value) ? value : undefined;
}

/** An invitation id as the till writes it (`inv_` and 32 hex), or undefined. */
export function readInvitationId(value: unknown): string | undefined {
  return typeof value === 'string' && INVITATION_ID.test(value) ? value : undefined;
}

/**
 * The email: null when nothing was sent (undefined, null or blank), the
 * trimmed address when it has the shape `x@y` within 254 characters and no
 * control character, undefined otherwise. Nothing more is checked: it is a
 * note, never used to send or to match anyone.
 */
export function readEmail(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || CONTROL.test(value)) return undefined;
  const email = value.trim();
  if (email.length === 0) return null;
  return email.length <= EMAIL_MAX && EMAIL.test(email) ? email : undefined;
}
