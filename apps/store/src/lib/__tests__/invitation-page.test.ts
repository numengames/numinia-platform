/**
 * Creating a community (2026-12-09): what the invitation's landing page shows
 * for a link, a session and a till.
 */

import { describe, expect, it } from 'vitest';
import type { AccountDesk, Asker } from '../accounts';
import { landingState } from '../invitation-page';

const TOKEN = 'A'.repeat(43);
const PERSON: Asker = { wallet: `0x${'cd'.repeat(20)}`, house: false };
const preview = (state: string) => ({
  ok: true,
  invitation: {
    communityId: 'reset',
    communityName: 'Reset',
    expiresAt: '2026-12-16T10:00:00.000Z',
    state,
  },
});
const desk = (readInvitation: unknown): AccountDesk =>
  ({ readInvitation }) as unknown as AccountDesk;

describe('the landing page', () => {
  it('is bad when the address carries no invitation token', async () => {
    expect(
      await landingState(
        desk(async () => preview('open')),
        PERSON,
        '',
      ),
    ).toEqual({ at: 'bad' });
    expect(
      await landingState(
        desk(async () => preview('open')),
        PERSON,
        '?t=short',
      ),
    ).toEqual({ at: 'bad' });
  });

  it('is unavailable without a till, or when it throws', async () => {
    expect(await landingState(null, PERSON, `?t=${TOKEN}`)).toEqual({ at: 'unavailable' });
    const failing = desk(async () => Promise.reject(new Error('down')));
    expect(await landingState(failing, PERSON, `?t=${TOKEN}`)).toEqual({ at: 'unavailable' });
  });

  it('is unknown for a link the till does not know', async () => {
    const unknown = desk(async () => ({ ok: false, problems: ['no such invitation'] }));
    expect(await landingState(unknown, PERSON, `?t=${TOKEN}`)).toEqual({ at: 'unknown' });
  });

  it('says why a link is closed, with the community’s name', async () => {
    for (const why of ['accepted', 'revoked', 'expired'] as const) {
      expect(
        await landingState(
          desk(async () => preview(why)),
          null,
          `?t=${TOKEN}`,
        ),
      ).toEqual({
        at: 'closed',
        why,
        communityName: 'Reset',
      });
    }
  });

  it('offers the door to somebody signed out and «Aceptar» to somebody signed in', async () => {
    const open = desk(async () => preview('open'));
    const out = await landingState(open, null, `?t=${TOKEN}`);
    expect(out.at).toBe('out');
    const ready = await landingState(open, PERSON, `?t=${TOKEN}`);
    expect(ready).toMatchObject({ at: 'ready', invitation: { communityName: 'Reset' } });
  });
});
