/**
 * The store's side of the invitation rules (apps/till pins the real ones):
 * how a token, an id and an email are read, how a token is drawn and hashed,
 * and when an invitation ends.
 */

import { describe, expect, it } from 'vitest';
import {
  EMAIL_MAX,
  INVITATION_DAYS,
  hashInvitationToken,
  invitationExpiresAt,
  invitationIdOf,
  newInvitationToken,
  readInvitationEmail,
  readInvitationId,
  readInvitationToken,
} from '../community-invitations';

describe('community invitations, the store’s readers', () => {
  it('lasts seven days', () => {
    expect(INVITATION_DAYS).toBe(7);
    expect(invitationExpiresAt(new Date('2026-12-10T10:00:00.000Z'))).toBe(
      '2026-12-17T10:00:00.000Z',
    );
  });

  it('draws a 43-character base64url token, a different one each time', () => {
    const token = newInvitationToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newInvitationToken()).not.toBe(token);
    expect(readInvitationToken(token)).toBe(token);
  });

  it('keeps only the SHA-256 of a token, in lowercase hex', async () => {
    expect(await hashInvitationToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('reads a token and an id as written, and nothing else', () => {
    for (const value of [`${'a'.repeat(44)}`, 'a'.repeat(42), `${'a'.repeat(42)}+`, '', null, 7]) {
      expect(readInvitationToken(value)).toBeUndefined();
    }
    const id = invitationIdOf(255);
    expect(id).toBe(`inv_${'0'.repeat(30)}ff`);
    expect(readInvitationId(id)).toBe(id);
    for (const value of ['inv_', `req_${'0'.repeat(32)}`, `${id}0`, 7]) {
      expect(readInvitationId(value)).toBeUndefined();
    }
  });

  it('reads the email as a note: none is null, an address is trimmed, a bad one is refused', () => {
    expect(readInvitationEmail(undefined)).toBeNull();
    expect(readInvitationEmail(null)).toBeNull();
    expect(readInvitationEmail('   ')).toBeNull();
    expect(readInvitationEmail('  ana@example.org ')).toBe('ana@example.org');
    for (const value of ['ana', 'a b@c.d', 'a@b@c', 7, 'ana@exa\u0000mple.org']) {
      expect(readInvitationEmail(value)).toBeUndefined();
    }
    expect(readInvitationEmail(`${'a'.repeat(EMAIL_MAX)}@example.org`)).toBeUndefined();
    const longest = `${'a'.repeat(EMAIL_MAX - 4)}@b.c`;
    expect(readInvitationEmail(longest)).toBe(longest);
  });
});
