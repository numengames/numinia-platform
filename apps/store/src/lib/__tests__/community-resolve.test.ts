/**
 * Which communities are public right now: the register with the till's cards
 * over it, those born on the site included. A card that is hidden, or whose
 * community is closed, withdraws it; cards that cannot be read list nothing.
 */

import { describe, expect, it, vi } from 'vitest';
import { NOT_IMPLEMENTED, type AccountDesk, type DeskCommunityCard } from '../accounts';
import type { Community } from '../communities';
import { listedFor, mergedCommunities } from '../community-resolve';

const quiet = vi.fn();
const register = [
  { id: 'filed', name: 'Filed', visibility: 'public' },
  { id: 'prepared', name: 'Prepared', visibility: 'house' },
] as unknown as readonly Community[];

const card = (communityId: string, published: boolean): DeskCommunityCard => ({
  communityId,
  name: communityId,
  kind: { es: 'Club', en: 'Club' },
  summary: { es: 'Resumen', en: 'Summary' },
  places: ['online'],
  links: [],
  published,
  editedBy: `0x${'99'.repeat(20)}`,
  editedAt: '2026-12-19T09:00:00.000Z',
});

/** The till: every card to the house; to anyone else the published ones of open communities. */
const till = (cards: readonly DeskCommunityCard[], closed: readonly string[] = []) =>
  ({
    closures: async () => ({ ok: true, closures: closed.map(closure) }),
    communityCards: async (house: boolean) => ({
      ok: true,
      cards: cards.filter(
        (entry) => house || (entry.published && !closed.includes(entry.communityId)),
      ),
    }),
  }) as unknown as AccountDesk;

const closure = (communityId: string) => ({
  communityId,
  accountId: null,
  state: 'trash',
  requestedAt: '2026-12-19T09:00:00.000Z',
  restoreUntil: '2027-01-19T09:00:00.000Z',
  booksLockedUntil: null,
  refunds: [],
});

const ids = async (desk: AccountDesk): Promise<string[]> => {
  const read = await mergedCommunities(desk, register, quiet);
  if (!read.ok) throw new Error(`refused ${read.response.status}`);
  return read.communities.map(({ id }) => id).sort();
};

describe('mergedCommunities', () => {
  it('is the register’s published ones when the till has no card', async () => {
    expect(await ids(till([]))).toEqual(['filed']);
  });

  it('adds a community born on the site, and a prepared one, once their card is published', async () => {
    expect(await ids(till([card('born', true), card('prepared', true)]))).toEqual([
      'born',
      'filed',
      'prepared',
    ]);
  });

  it('leaves out a hidden card, over a file or alone', async () => {
    expect(await ids(till([card('born', false), card('filed', false)]))).toEqual([]);
  });

  it('leaves out a closed community, whatever its card says', async () => {
    const desk = till([card('born', true), card('filed', true)], ['born', 'filed']);
    expect(await ids(desk)).toEqual([]);
  });

  it('leaves out a closed community of the register that never had a card', async () => {
    expect(await ids(till([], ['filed']))).toEqual([]);
  });

  it('names apart those in preparation: never a withdrawn, published or closed one', async () => {
    const preparing = async (desk: AccountDesk) => {
      const read = await mergedCommunities(desk, register, quiet);
      return read.ok && (read.preparing ?? []).map(({ id }) => id);
    };
    expect(await preparing(till([card('filed', false), card('born', false)]))).toEqual([
      'prepared',
    ]);
    expect(await preparing(till([card('prepared', true)]))).toEqual([]);
    expect(await preparing(till([], ['prepared']))).toEqual([]);
  });

  it('a till older than closing has none to apply', async () => {
    const old = {
      communityCards: async () => ({ ok: true, cards: [] }),
      closures: async () => {
        throw new TypeError(`The desk ${NOT_IMPLEMENTED} "closures".`);
      },
    } as unknown as AccountDesk;
    expect(await ids(old)).toEqual(['filed']);
  });

  it('negative: closures that cannot be read list nothing', async () => {
    const desk = {
      communityCards: async () => ({ ok: true, cards: [] }),
      closures: async () => {
        throw new Error('down');
      },
    } as unknown as AccountDesk;
    const read = await mergedCommunities(desk, register, quiet);
    expect(read.ok).toBe(false);
    if (!read.ok) expect(read.response.status).toBe(502);
  });

  it('without a till there is the register alone', async () => {
    const read = await mergedCommunities(null, register);
    expect(read.ok && read.communities.map(({ id }) => id)).toEqual(['filed']);
  });

  it('a till older than the cards has none: the register alone', async () => {
    const old = {
      communityCards: async () => {
        throw new TypeError(`The desk ${NOT_IMPLEMENTED} "communityCards".`);
      },
    } as unknown as AccountDesk;
    expect(await ids(old)).toEqual(['filed']);
  });

  it('negative: a read that fails lists nothing, whichever of the two it is', async () => {
    for (const failing of [true, false]) {
      const desk = {
        communityCards: async (house: boolean) => {
          if (house === failing) throw new Error('down');
          return { ok: true, cards: [] };
        },
      } as unknown as AccountDesk;
      const read = await mergedCommunities(desk, register, quiet);
      expect(read.ok).toBe(false);
      if (!read.ok) expect(read.response.status).toBe(502);
    }
  });
});

describe('what the routes of a community answer about', () => {
  const read = {
    ok: true,
    communities: [register[0]],
    preparing: [register[1]],
  } as unknown as Parameters<typeof listedFor>[1];

  it('adds those in preparation for the house alone', () => {
    expect(listedFor({ house: true }, read).map(({ id }) => id)).toEqual(['filed', 'prepared']);
    expect(listedFor({ house: false }, read).map(({ id }) => id)).toEqual(['filed']);
    expect(listedFor(null, read).map(({ id }) => id)).toEqual(['filed']);
    const { preparing: _, ...published } = read;
    expect(listedFor({ house: true }, published)).toEqual(read.communities);
  });
});
