/**
 * Creating a community (2026-12-09), in the browser: what the house's room and
 * the invitation's landing page ask the store's routes and how they read the
 * answers back. No token is ever read from anything but the answer that makes
 * the link.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  acceptLink,
  appointOracle,
  invitationLink,
  inviteOwner,
  loadInvitations,
  loadOracles,
  openOne,
  readInvitationView,
  revokeInvitation,
  untilDate,
} from '../invitation-client';

const TOKEN = 'A'.repeat(43);
const view = {
  id: `inv_${'0'.repeat(32)}`,
  communityId: 'reset',
  email: null,
  createdAt: '2026-12-09T10:00:00.000Z',
  expiresAt: '2026-12-16T10:00:00.000Z',
  state: 'open',
};
const reply = (status: number, body: unknown): Response =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const fetching = (response: Response | Error): typeof fetch =>
  vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response.clone();
  }) as unknown as typeof fetch;

describe('reading an invitation', () => {
  it('accepts the shape the store answers and nothing else', () => {
    expect(readInvitationView(view)).toEqual(view);
    expect(readInvitationView({ ...view, email: 'a@b.co' })?.email).toBe('a@b.co');
    expect(readInvitationView({ ...view, state: 'lost' })).toBeNull();
    expect(readInvitationView({ ...view, email: 5 })).toBeNull();
    expect(readInvitationView({ ...view, id: 1 })).toBeNull();
    expect(readInvitationView({ ...view, communityId: 1 })).toBeNull();
    expect(readInvitationView({ ...view, createdAt: 1 })).toBeNull();
    expect(readInvitationView({ ...view, expiresAt: 1 })).toBeNull();
    expect(readInvitationView(null)).toBeNull();
    expect(readInvitationView([])).toBeNull();
  });

  it('finds the open one in a list', () => {
    expect(openOne([{ ...view, state: 'revoked' } as never, view as never])?.state).toBe('open');
    expect(openOne([])).toBeUndefined();
  });

  it('says the day it runs out in the reader’s language, and a dash when it cannot', () => {
    expect(untilDate('2026-12-16T10:00:00.000Z', 'es', 'UTC')).toBe('16 de diciembre de 2026');
    expect(untilDate('2026-12-16T10:00:00.000Z', 'en', 'UTC')).toBe('December 16, 2026');
    expect(untilDate('2026-12-16T10:00:00.000Z', 'en')).toMatch(/2026/);
    expect(untilDate('nope', 'es')).toBe('—');
  });

  it('builds the link from this site, the landing page and the token', () => {
    expect(invitationLink('https://numinia.test', '/es/invitacion/', 'a+b')).toBe(
      'https://numinia.test/es/invitacion/?t=a%2Bb',
    );
  });
});

describe('accepting the link', () => {
  it('answers the community and the account', async () => {
    const fetchFn = fetching(reply(200, { ok: true, communityId: 'reset', accountId: 'acc_t_1' }));
    expect(await acceptLink(fetchFn, TOKEN)).toEqual({
      ok: true,
      communityId: 'reset',
      accountId: 'acc_t_1',
    });
    expect(fetchFn).toHaveBeenCalledWith(
      '/api/invitation',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ token: TOKEN }) }),
    );
  });

  it('names each failure: signed out, closed meanwhile, anything else', async () => {
    expect(await acceptLink(fetching(reply(401, { error: 'sign-in' })), TOKEN)).toEqual({
      ok: false,
      why: 'signed-out',
    });
    expect(await acceptLink(fetching(reply(409, {})), TOKEN)).toEqual({ ok: false, why: 'closed' });
    expect(await acceptLink(fetching(reply(404, {})), TOKEN)).toEqual({ ok: false, why: 'closed' });
    expect(await acceptLink(fetching(reply(200, { ok: true })), TOKEN)).toEqual({
      ok: false,
      why: 'other',
    });
    expect(await acceptLink(fetching(reply(500, 'oops')), TOKEN)).toEqual({
      ok: false,
      why: 'other',
    });
    expect(await acceptLink(fetching(new Error('offline')), TOKEN)).toEqual({
      ok: false,
      why: 'other',
    });
  });
});

describe('inviting', () => {
  const body = (fetchFn: typeof fetch): unknown =>
    JSON.parse(
      ((fetchFn as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![1] as { body: string }).body,
    );

  it('sends the email only when one was typed and gives the token back', async () => {
    const fetchFn = fetching(reply(200, { ok: true, invitation: view, token: TOKEN }));
    expect(await inviteOwner(fetchFn, 'reset', 'Reset', '  ')).toEqual({
      ok: true,
      invitation: view,
      token: TOKEN,
    });
    expect(body(fetchFn)).toEqual({ community: 'reset', name: 'Reset' });
    const typed = fetching(reply(200, { ok: true, invitation: view, token: TOKEN }));
    await inviteOwner(typed, 'reset', 'Reset', ' ana@example.org ');
    expect(body(typed)).toEqual({ community: 'reset', name: 'Reset', email: 'ana@example.org' });
  });

  it('names the refusals: an open invitation, an owner already, a bad email, anything else', async () => {
    const refused = (status: number, problems: string[]) =>
      fetching(reply(status, { error: 'refused', problems }));
    expect(
      await inviteOwner(
        refused(409, ['that community has an open invitation: revoke it to invite again']),
        'r',
        'R',
        '',
      ),
    ).toEqual({ ok: false, why: 'open' });
    expect(
      await inviteOwner(refused(409, ['that community has an owner already']), 'r', 'R', ''),
    ).toEqual({ ok: false, why: 'owned' });
    expect(await inviteOwner(refused(400, ['email must be an address']), 'r', 'R', 'x')).toEqual({
      ok: false,
      why: 'email',
    });
    expect(await inviteOwner(refused(403, []), 'r', 'R', '')).toEqual({ ok: false, why: 'other' });
    expect(await inviteOwner(fetching(reply(500, 'x')), 'r', 'R', '')).toEqual({
      ok: false,
      why: 'other',
    });
    expect(
      await inviteOwner(fetching(reply(200, { ok: true, invitation: view })), 'r', 'R', ''),
    ).toEqual({ ok: false, why: 'other' });
    expect(
      await inviteOwner(
        fetching(reply(200, { ok: true, invitation: {}, token: TOKEN })),
        'r',
        'R',
        '',
      ),
    ).toEqual({ ok: false, why: 'other' });
    expect(await inviteOwner(fetching(new Error('offline')), 'r', 'R', '')).toEqual({
      ok: false,
      why: 'other',
    });
  });
});

describe('the house’s list, withdrawal and Oracles', () => {
  it('reads a community’s invitations, or null when the store could not say', async () => {
    expect(
      await loadInvitations(fetching(reply(200, { ok: true, invitations: [view] })), 'reset'),
    ).toEqual([view]);
    expect(
      await loadInvitations(fetching(reply(200, { ok: true, invitations: [{}] })), 'reset'),
    ).toBeNull();
    expect(await loadInvitations(fetching(reply(200, { ok: true })), 'reset')).toBeNull();
    expect(await loadInvitations(fetching(reply(403, {})), 'reset')).toBeNull();
    expect(await loadInvitations(fetching(new Error('offline')), 'reset')).toBeNull();
  });

  it('withdraws an invitation: true only when the store said so', async () => {
    expect(await revokeInvitation(fetching(reply(200, { ok: true })), view.id)).toBe(true);
    expect(await revokeInvitation(fetching(reply(409, {})), view.id)).toBe(false);
    expect(await revokeInvitation(fetching(new Error('offline')), view.id)).toBe(false);
  });

  it('reads the Oracles, the asking one first, or null', async () => {
    const oracles = [
      { wallet: '0xa', name: 'Ana', you: true },
      { wallet: '0xb', name: '0xb', you: false },
    ];
    expect(await loadOracles(fetching(reply(200, { ok: true, oracles })))).toEqual(oracles);
    expect(
      await loadOracles(fetching(reply(200, { ok: true, oracles: [{ wallet: 1 }] }))),
    ).toBeNull();
    expect(await loadOracles(fetching(reply(200, { ok: true })))).toBeNull();
    expect(await loadOracles(fetching(reply(403, {})))).toBeNull();
    expect(await loadOracles(fetching(new Error('offline')))).toBeNull();
  });

  it('names an Oracle: true only when the store said so', async () => {
    expect(await appointOracle(fetching(reply(200, { ok: true })), 'reset', 'Reset', '0xa')).toBe(
      true,
    );
    expect(await appointOracle(fetching(reply(400, {})), 'reset', 'Reset', '0xa')).toBe(false);
    expect(await appointOracle(fetching(new Error('offline')), 'reset', 'Reset', '0xa')).toBe(
      false,
    );
  });
});

describe('answers that are not JSON', () => {
  it('are read as nothing', async () => {
    expect(await loadInvitations(fetching(reply(200, 'not json')), 'reset')).toBeNull();
    expect(await loadOracles(fetching(reply(200, 'not json')))).toBeNull();
    expect(await acceptLink(fetching(reply(200, 'not json')), TOKEN)).toEqual({
      ok: false,
      why: 'other',
    });
  });
});
