/**
 * Creating a community (2026-12-09) at the store's doors: the house makes,
 * lists and withdraws invitations and names an Oracle for the time being; the
 * link's holder reads and accepts it. An Oracle's session alone is answered
 * at the house's doors (403 before the body is read), nobody is told a token
 * but in the answer that makes the link, and the desk is never told `house`
 * when a person accepts.
 */

import { describe, expect, it, vi } from 'vitest';
import type { AccountDesk, Asker } from '../accounts';
import {
  answerInvitationAccept,
  answerInvitationPreview,
  answerInvitations,
  answerInvite,
  answerOracles,
  answerRevoke,
  answerStandIn,
  readCommunityName,
  readInviteBody,
  readStandInBody,
} from '../community-invitation-doors';
import { INVITATION_PROBLEMS } from '../community-invitations';

const HOUSE: Asker = { wallet: `0x${'AB'.repeat(20)}`, house: true };
const PERSON: Asker = { wallet: `0x${'cd'.repeat(20)}`, house: false };
const ORACLE = `0x${'ef'.repeat(20)}`;
const TOKEN = 'A'.repeat(43);
const quiet = vi.fn();

const invitation = {
  id: `inv_${'0'.repeat(32)}`,
  communityId: 'reset',
  email: 'ana@example.org',
  createdAt: '2026-12-09T10:00:00.000Z',
  expiresAt: '2026-12-16T10:00:00.000Z',
  state: 'open' as const,
};
const json = async (response: Response): Promise<Record<string, unknown>> =>
  (await response.json()) as Record<string, unknown>;
const send = (method: string, body: unknown, type = 'application/json'): Request =>
  new Request('https://numinia.test/api', {
    method,
    headers: { 'content-type': type },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const desk = (methods: Record<string, unknown>): AccountDesk => methods as unknown as AccountDesk;

describe('the bodies', () => {
  it('reads a community name trimmed, 1 to 80 characters', () => {
    expect(readCommunityName('  Reset ')).toBe('Reset');
    expect(readCommunityName('')).toBeUndefined();
    expect(readCommunityName('   ')).toBeUndefined();
    expect(readCommunityName('x'.repeat(81))).toBeUndefined();
    expect(readCommunityName(7)).toBeUndefined();
  });

  it('reads the invitation body: community, name, an email or none, nothing else', () => {
    expect(readInviteBody({ community: 'reset', name: 'Reset' })).toEqual({
      community: 'reset',
      name: 'Reset',
      email: null,
    });
    expect(readInviteBody({ community: 'reset', name: 'Reset', email: 'a@b.co' })?.email).toBe(
      'a@b.co',
    );
    expect(readInviteBody({ community: 'reset', name: 'Reset', email: 'nope' })).toBeNull();
    expect(readInviteBody({ community: 'reset', name: 'Reset', extra: 1 })).toBeNull();
    expect(readInviteBody({ community: 'Reset!', name: 'Reset' })).toBeNull();
    expect(readInviteBody({ community: 'reset' })).toBeNull();
    expect(readInviteBody([])).toBeNull();
    expect(readInviteBody(null)).toBeNull();
  });

  it('reads the stand-in body with the wallet lowercase and the name optional', () => {
    expect(
      readStandInBody({ community: 'reset', wallet: ORACLE.toUpperCase().replace('0X', '0x') }),
    ).toEqual({
      community: 'reset',
      wallet: ORACLE,
      name: null,
    });
    expect(readStandInBody({ community: 'reset', wallet: ORACLE, name: ' Reset ' })?.name).toBe(
      'Reset',
    );
    expect(readStandInBody({ community: 'reset', wallet: ORACLE, name: '' })).toBeNull();
    expect(readStandInBody({ community: 'reset', wallet: 'nope' })).toBeNull();
    expect(readStandInBody({ community: 'reset', wallet: ORACLE, more: 1 })).toBeNull();
    expect(readStandInBody('x')).toBeNull();
  });
});

describe('POST /api/admin/community-invitation', () => {
  const made = { ok: true, invitation, token: TOKEN };

  it('answers the house with the link’s token, once, asking the till as the house', async () => {
    const inviteOwner = vi.fn(async () => made);
    const reply = await answerInvite(
      desk({ inviteOwner }),
      HOUSE,
      send('POST', { community: 'reset', name: 'Reset' }),
      quiet,
    );
    expect(reply.status).toBe(200);
    expect(await json(reply)).toEqual({ ok: true, invitation, token: TOKEN });
    expect(inviteOwner).toHaveBeenCalledWith(
      HOUSE.wallet.toLowerCase(),
      true,
      'reset',
      'Reset',
      null,
    );
  });

  it('refuses everybody else before reading the body', async () => {
    const inviteOwner = vi.fn(async () => made);
    const request = send('POST', 'not json', 'text/plain');
    expect((await answerInvite(desk({ inviteOwner }), PERSON, request)).status).toBe(403);
    expect((await answerInvite(desk({ inviteOwner }), null, request)).status).toBe(403);
    expect(inviteOwner).not.toHaveBeenCalled();
  });

  it('answers 400 for a body out of shape, 503 without a desk, 502 when the till fails', async () => {
    expect((await answerInvite(desk({}), HOUSE, send('POST', { community: 'reset' }))).status).toBe(
      400,
    );
    expect((await answerInvite(desk({}), HOUSE, send('POST', 'x', 'text/plain'))).status).toBe(415);
    expect(
      (await answerInvite(null, HOUSE, send('POST', { community: 'reset', name: 'R' }))).status,
    ).toBe(503);
    const failing = desk({ inviteOwner: async () => Promise.reject(new Error('boom')) });
    expect(
      (await answerInvite(failing, HOUSE, send('POST', { community: 'reset', name: 'R' }), quiet))
        .status,
    ).toBe(502);
    const odd = desk({ inviteOwner: async () => ({ ok: true }) });
    expect(
      (await answerInvite(odd, HOUSE, send('POST', { community: 'reset', name: 'R' }), quiet))
        .status,
    ).toBe(502);
  });

  it('carries the till’s refusals: 409 when it has an owner or an open invitation, 403 for not the house, else 400', async () => {
    const refuse = (problem: string) =>
      desk({ inviteOwner: async () => ({ ok: false, problems: [problem] }) });
    const body = send('POST', { community: 'reset', name: 'R' });
    const status = async (problem: string) =>
      (await answerInvite(refuse(problem), HOUSE, body.clone(), quiet)).status;
    expect(await status(INVITATION_PROBLEMS.hasOwner)).toBe(409);
    expect(await status(INVITATION_PROBLEMS.openInvitation)).toBe(409);
    expect(await status(INVITATION_PROBLEMS.notOpen)).toBe(409);
    expect(await status(INVITATION_PROBLEMS.notHouse)).toBe(403);
    expect(await status(INVITATION_PROBLEMS.noSuchInvitation)).toBe(404);
    expect(await status(INVITATION_PROBLEMS.email)).toBe(400);
  });
});

describe('GET /api/admin/community-invitation', () => {
  const url = (query: string) =>
    new URL(`https://numinia.test/api/admin/community-invitation${query}`);

  it('lists a community’s invitations to the house, no token among them', async () => {
    const communityInvitations = vi.fn(async () => ({ ok: true, invitations: [invitation] }));
    const reply = await answerInvitations(
      desk({ communityInvitations }),
      HOUSE,
      url('?community=reset'),
      quiet,
    );
    expect(await json(reply)).toEqual({ ok: true, invitations: [invitation] });
    expect(communityInvitations).toHaveBeenCalledWith(HOUSE.wallet.toLowerCase(), true, 'reset');
  });

  it('refuses everybody else, a bad id, no desk, a till refusal', async () => {
    expect((await answerInvitations(desk({}), PERSON, url('?community=reset'))).status).toBe(403);
    expect((await answerInvitations(desk({}), HOUSE, url(''))).status).toBe(400);
    expect((await answerInvitations(null, HOUSE, url('?community=reset'))).status).toBe(503);
    const refusing = desk({
      communityInvitations: async () => ({ ok: false, problems: [INVITATION_PROBLEMS.notHouse] }),
    });
    expect((await answerInvitations(refusing, HOUSE, url('?community=reset'), quiet)).status).toBe(
      403,
    );
  });
});

describe('DELETE /api/admin/community-invitation', () => {
  it('withdraws an open invitation for the house', async () => {
    const revokeInvitation = vi.fn(async () => ({
      ok: true,
      invitation: { ...invitation, state: 'revoked' },
    }));
    const reply = await answerRevoke(
      desk({ revokeInvitation }),
      HOUSE,
      send('DELETE', { id: invitation.id }),
      quiet,
    );
    expect(((await json(reply))['invitation'] as { state: string }).state).toBe('revoked');
    expect(revokeInvitation).toHaveBeenCalledWith(HOUSE.wallet.toLowerCase(), true, invitation.id);
  });

  it('refuses everybody else, a body out of shape, no desk and a till refusal', async () => {
    expect((await answerRevoke(desk({}), PERSON, send('DELETE', { id: 'x' }))).status).toBe(403);
    expect((await answerRevoke(desk({}), HOUSE, send('DELETE', { id: 'x', more: 1 }))).status).toBe(
      400,
    );
    expect((await answerRevoke(desk({}), HOUSE, send('DELETE', { id: 7 }))).status).toBe(400);
    expect((await answerRevoke(desk({}), HOUSE, send('DELETE', 'x', 'text/plain'))).status).toBe(
      415,
    );
    expect((await answerRevoke(null, HOUSE, send('DELETE', { id: invitation.id }))).status).toBe(
      503,
    );
    const refusing = desk({
      revokeInvitation: async () => ({
        ok: false,
        problems: [INVITATION_PROBLEMS.noSuchInvitation],
      }),
    });
    expect(
      (await answerRevoke(refusing, HOUSE, send('DELETE', { id: invitation.id }), quiet)).status,
    ).toBe(404);
  });
});

describe('the Oracles a community may be left to', () => {
  it('lists the asker first and each Oracle once, named by the census when it can', async () => {
    const citizens = vi.fn(async (_me: string, _house: boolean, wallet: string) =>
      wallet === ORACLE
        ? { ok: true, people: [{ wallet: ORACLE, name: 'Ana' }] }
        : { ok: true, people: [] },
    );
    const reply = await answerOracles(desk({ citizens }), HOUSE, [
      ORACLE,
      HOUSE.wallet,
      ORACLE.toUpperCase().replace('0X', '0x'),
    ]);
    const { oracles } = (await json(reply)) as {
      oracles: { wallet: string; name: string; you: boolean }[];
    };
    expect(oracles.map((one) => one.wallet)).toEqual([HOUSE.wallet.toLowerCase(), ORACLE]);
    expect(oracles[0]).toMatchObject({ you: true, name: '0xabab…abab' });
    expect(oracles[1]).toMatchObject({ you: false, name: 'Ana' });
  });

  it('falls back to the short wallet when the census cannot say, throws, or there is no desk', async () => {
    const broken = desk({ citizens: async () => Promise.reject(new Error('down')) });
    const odd = desk({ citizens: async () => ({ nonsense: true }) });
    for (const candidate of [broken, odd, null]) {
      const reply = await answerOracles(candidate, HOUSE, []);
      const { oracles } = (await json(reply)) as { oracles: { name: string }[] };
      expect(oracles[0]?.name).toMatch(/^0x/);
    }
  });

  it('is the house’s alone', async () => {
    expect((await answerOracles(desk({}), PERSON, [])).status).toBe(403);
    expect((await answerOracles(desk({}), null, [])).status).toBe(403);
  });
});

describe('POST /api/admin/community-stand-in', () => {
  const body = { community: 'reset', wallet: ORACLE, name: 'Reset' };
  const placed = { ok: true, communityId: 'reset', wallet: ORACLE };

  it('names an Oracle of the env’s list as the owner for the time being', async () => {
    const appointStandIn = vi.fn(async () => placed);
    const reply = await answerStandIn(
      desk({ appointStandIn }),
      HOUSE,
      [ORACLE],
      send('POST', body),
      quiet,
    );
    expect(await json(reply)).toEqual(placed);
    expect(appointStandIn).toHaveBeenCalledWith(
      HOUSE.wallet.toLowerCase(),
      true,
      'reset',
      ORACLE,
      'Reset',
    );
  });

  it('may name the asking Oracle even when the list does not hold it', async () => {
    const appointStandIn = vi.fn(async () => placed);
    const mine = { community: 'reset', wallet: HOUSE.wallet };
    const reply = await answerStandIn(
      desk({ appointStandIn }),
      HOUSE,
      [],
      send('POST', mine),
      quiet,
    );
    expect(reply.status).toBe(200);
  });

  it('refuses a wallet that is no Oracle, everybody else, a bad body, no desk and a till refusal', async () => {
    const appointStandIn = vi.fn(async () => placed);
    expect(
      (await answerStandIn(desk({ appointStandIn }), HOUSE, [], send('POST', body))).status,
    ).toBe(400);
    expect(
      (await answerStandIn(desk({ appointStandIn }), PERSON, [ORACLE], send('POST', body))).status,
    ).toBe(403);
    expect(
      (
        await answerStandIn(
          desk({ appointStandIn }),
          HOUSE,
          [ORACLE],
          send('POST', { community: 'reset' }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await answerStandIn(
          desk({ appointStandIn }),
          HOUSE,
          [ORACLE],
          send('POST', 'x', 'text/plain'),
        )
      ).status,
    ).toBe(415);
    expect((await answerStandIn(null, HOUSE, [ORACLE], send('POST', body))).status).toBe(503);
    expect(appointStandIn).not.toHaveBeenCalled();
    const refusing = desk({
      appointStandIn: async () => ({ ok: false, problems: [INVITATION_PROBLEMS.hasOwner] }),
    });
    expect((await answerStandIn(refusing, HOUSE, [ORACLE], send('POST', body), quiet)).status).toBe(
      409,
    );
  });
});

describe('GET /api/invitation', () => {
  const url = (query: string) => new URL(`https://numinia.test/api/invitation${query}`);
  const preview = {
    communityId: 'reset',
    communityName: 'Reset',
    expiresAt: invitation.expiresAt,
    state: 'open' as const,
  };

  it('tells anyone holding the link what it is for, without a wallet', async () => {
    const readInvitation = vi.fn(async () => ({ ok: true, invitation: preview }));
    const reply = await answerInvitationPreview(
      desk({ readInvitation }),
      url(`?token=${TOKEN}`),
      quiet,
    );
    expect(await json(reply)).toEqual({ ok: true, invitation: preview });
    expect(readInvitation).toHaveBeenCalledWith(TOKEN);
  });

  it('answers 400 for no token, 503 without a desk, 404 for a link the till does not know', async () => {
    expect((await answerInvitationPreview(desk({}), url(''))).status).toBe(400);
    expect((await answerInvitationPreview(null, url(`?token=${TOKEN}`))).status).toBe(503);
    const unknown = desk({
      readInvitation: async () => ({ ok: false, problems: [INVITATION_PROBLEMS.noSuchInvitation] }),
    });
    expect((await answerInvitationPreview(unknown, url(`?token=${TOKEN}`), quiet)).status).toBe(
      404,
    );
  });
});

describe('POST /api/invitation', () => {
  const accepted = {
    ok: true,
    invitation: { ...invitation, state: 'accepted' },
    accountId: 'acc_t_1',
  };

  it('makes the signed-in person the owner, asking the till without `house`', async () => {
    const acceptInvitation = vi.fn(async () => accepted);
    const reply = await answerInvitationAccept(
      desk({ acceptInvitation }),
      HOUSE,
      send('POST', { token: TOKEN }),
      quiet,
    );
    expect(await json(reply)).toEqual({ ok: true, communityId: 'reset', accountId: 'acc_t_1' });
    expect(acceptInvitation).toHaveBeenCalledWith(HOUSE.wallet.toLowerCase(), TOKEN);
  });

  it('answers 401 with no session, 400 for a body out of shape, 503 without a desk', async () => {
    expect(
      (await answerInvitationAccept(desk({}), null, send('POST', { token: TOKEN }))).status,
    ).toBe(401);
    expect(
      (await answerInvitationAccept(desk({}), PERSON, send('POST', { token: 'short' }))).status,
    ).toBe(400);
    expect(
      (await answerInvitationAccept(desk({}), PERSON, send('POST', { token: TOKEN, more: 1 })))
        .status,
    ).toBe(400);
    expect(
      (await answerInvitationAccept(desk({}), PERSON, send('POST', 'x', 'text/plain'))).status,
    ).toBe(415);
    expect(
      (await answerInvitationAccept(null, PERSON, send('POST', { token: TOKEN }))).status,
    ).toBe(503);
  });

  it('answers 409 for a link used, withdrawn or run out', async () => {
    const closed = desk({
      acceptInvitation: async () => ({ ok: false, problems: [INVITATION_PROBLEMS.notOpen] }),
    });
    expect(
      (await answerInvitationAccept(closed, PERSON, send('POST', { token: TOKEN }), quiet)).status,
    ).toBe(409);
  });
});

describe('a till that fails', () => {
  const down = async (): Promise<never> => Promise.reject(new Error('down'));
  const url = (query: string) => new URL(`https://numinia.test/api${query}`);

  it('is answered 502 at every door, never an owner made', async () => {
    const failing = desk({
      communityInvitations: down,
      revokeInvitation: down,
      appointStandIn: down,
      readInvitation: down,
      acceptInvitation: down,
    });
    const statuses = [
      await answerInvitations(failing, HOUSE, url('?community=reset'), quiet),
      await answerRevoke(failing, HOUSE, send('DELETE', { id: invitation.id }), quiet),
      await answerStandIn(
        failing,
        HOUSE,
        [ORACLE],
        send('POST', { community: 'reset', wallet: ORACLE }),
        quiet,
      ),
      await answerInvitationPreview(failing, url(`?token=${TOKEN}`), quiet),
      await answerInvitationAccept(failing, PERSON, send('POST', { token: TOKEN }), quiet),
    ].map((reply) => reply.status);
    expect(statuses).toEqual([502, 502, 502, 502, 502]);
  });
});
