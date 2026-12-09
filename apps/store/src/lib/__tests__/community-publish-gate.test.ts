/**
 * D-133 (2026-12-09): a community is published only once it has its owner.
 * The gate asks the till through the desk and fails closed.
 */

import { describe, expect, it, vi } from 'vitest';
import type { AccountDesk } from '../accounts';
import { mayPublish, ownerStateOf } from '../community-publish-gate';

const WALLET = `0x${'AB'.repeat(20)}`;
const desk = (myCommunityRequests: unknown): AccountDesk =>
  ({ myCommunityRequests }) as unknown as AccountDesk;

describe('who owns a community, as the till says', () => {
  it('is owned when the standing has an owner, asked as the lowercase wallet', async () => {
    const ask = vi.fn(async () => ({
      ok: true,
      requests: [],
      standing: { member: false, hasOwner: true },
    }));
    expect(await ownerStateOf(desk(ask), WALLET, 'reset')).toBe('owned');
    expect(ask).toHaveBeenCalledWith(WALLET.toLowerCase(), 'reset');
  });

  it('is unowned when it has none', async () => {
    const ask = async () => ({
      ok: true,
      requests: [],
      standing: { member: false, hasOwner: false },
    });
    expect(await ownerStateOf(desk(ask), WALLET, 'reset')).toBe('unowned');
  });

  it('is unknown when there is no desk, the till refuses, says no standing, or fails', async () => {
    expect(await ownerStateOf(null, WALLET, 'reset')).toBe('unknown');
    expect(
      await ownerStateOf(
        desk(async () => ({ ok: false, problems: ['x'] })),
        WALLET,
        'reset',
      ),
    ).toBe('unknown');
    expect(
      await ownerStateOf(
        desk(async () => ({ ok: true, requests: [] })),
        WALLET,
        'reset',
      ),
    ).toBe('unknown');
    expect(
      await ownerStateOf(
        desk(async () => Promise.reject(new Error('down'))),
        WALLET,
        'reset',
      ),
    ).toBe('unknown');
  });
});

describe('the gate', () => {
  it('opens for an owned community only', () => {
    expect(mayPublish('owned')).toBe(true);
    expect(mayPublish('unowned')).toBe(false);
    expect(mayPublish('unknown')).toBe(false);
  });
});
