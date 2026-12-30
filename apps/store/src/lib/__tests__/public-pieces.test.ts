import { describe, expect, it, vi } from 'vitest';
import type { AccountDesk } from '../accounts';
import { communityAccountId, type Community } from '../communities';
import { answerPublicPieces } from '../public-pieces';

const community = (id: string, extra: Partial<Community> = {}) =>
  ({ id, name: id, visibility: 'public', ...extra }) as Community;
const communities = [
  community('backfund'),
  community('linked', { team: 'acc_t_linked' }),
  community('draft', { visibility: 'house' } as Partial<Community>),
];
const url = (id: string) => new URL(`https://x.test/api/community-pieces?comunidad=${id}`);
const deskOf = (piecesOff: AccountDesk['piecesOff']) => ({ piecesOff }) as unknown as AccountDesk;

describe('the sections a public community turned off', () => {
  it('says them, and only them, to anybody', async () => {
    const piecesOff = vi.fn(async () => ({
      ok: true as const,
      off: ['archive'],
      vocabulary: 'x',
    }));
    const response = await answerPublicPieces(deskOf(piecesOff), url('backfund'), communities);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ off: ['archive'] });
    expect(piecesOff).toHaveBeenCalledWith(await communityAccountId('backfund'));
  });

  it('asks for the organization the register links', async () => {
    const piecesOff = vi.fn(async () => ({ ok: true as const, off: [] }));
    await answerPublicPieces(deskOf(piecesOff), url('linked'), communities);
    expect(piecesOff).toHaveBeenCalledWith('acc_t_linked');
  });

  it('says nothing of a community that is not public, and asks the till nothing', async () => {
    const piecesOff = vi.fn(async () => ({ ok: true as const, off: [] }));
    for (const id of ['draft', 'nobody']) {
      const response = await answerPublicPieces(deskOf(piecesOff), url(id), communities);
      expect(response.status).toBe(404);
    }
    expect(piecesOff).not.toHaveBeenCalled();
  });

  it('refuses what is not an id, and answers when the till cannot', async () => {
    const off = deskOf(async () => ({ ok: false, problems: ['no'] }));
    expect((await answerPublicPieces(off, url('NO!'), communities)).status).toBe(400);
    expect((await answerPublicPieces(null, url('backfund'), communities)).status).toBe(503);
    expect((await answerPublicPieces(off, url('backfund'), communities)).status).toBe(400);
    const down = deskOf(async () => {
      throw new Error('down');
    });
    const response = await answerPublicPieces(down, url('backfund'), communities, () => undefined);
    expect(response.status).toBe(502);
  });
});
