/**
 * A world's description, written by whoever runs the community that keeps the
 * world (D-124), the door's half: who may, what is refused, and where it goes —
 * against a fake till that answers the way the till does.
 */

import { describe, expect, it, vi } from 'vitest';
import type { AccountDesk, Asker } from '../accounts';
import type { ForgeDeps } from '../archive-forge';
import { communityAccountId, parseCommunity, type Community } from '../communities';
import { DESCRIPTION_PROBLEMS, type WorldDescription } from '../world-description';
import {
  answerDescription,
  answerPutDescription,
  viewOf,
  type DescriptionDoor,
  type Pen,
} from '../world-description-api';

const HOUSE: Asker = { wallet: `0x${'99'.repeat(20)}`, house: true };
const OWNER: Asker = { wallet: `0x${'a1'.repeat(20)}`, house: false };
const STRANGER: Asker = { wallet: `0x${'c3'.repeat(20)}`, house: false };
const NOW = new Date('2026-12-05T10:00:00.000Z');
const FOUND: WorldDescription = {
  title: 'Vic Plaza',
  card: { es: 'La plaza.', en: 'The square.' },
  updated: '2026-12-01',
  body: 'Texto.',
};
const vic: Community = parseCommunity('vic', {
  name: 'Vic',
  kind: { en: 'Community', es: 'Comunidad' },
  places: ['madrid'],
  summary: { en: 'A good place', es: 'Un buen sitio' },
});
const other: Community = parseCommunity('other', {
  name: 'Other',
  kind: { en: 'Community', es: 'Comunidad' },
  places: ['madrid'],
  summary: { en: 'Another', es: 'Otro' },
  team: 'acc_t_other',
});
const quiet = vi.fn();
const json = async (response: Response): Promise<Record<string, unknown>> =>
  (await response.json()) as Record<string, unknown>;

/** A till where `homes` keeps each world and OWNER holds `manage-organization` in vic's account. */
async function desk(
  given?: Record<string, string | null>,
  overrides: Partial<Record<'homeOf' | 'access', unknown>> = {},
): Promise<AccountDesk> {
  const vicAccount = await communityAccountId('vic');
  const homes = given ?? { 'vic-plaza': vicAccount };
  return {
    homeOf: vi.fn(async (world: string) => {
      const accountId = homes[world];
      return { ok: true, home: accountId == null ? null : { accountId } };
    }),
    access: vi.fn(async (wallet: string, account: string) => ({
      ok: true,
      permissions:
        wallet === OWNER.wallet.toLowerCase() && account === vicAccount
          ? ['manage-organization']
          : [],
    })),
    ...overrides,
  } as unknown as AccountDesk;
}

const forgeDeps = (): ForgeDeps => ({
  env: { url: 'http://forge.test', token: 'secret-token-value', owner: 'orgs', template: 'mould' },
  fetchImpl: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/repos/orgs/org-vic')) return new Response('{"default_branch":"main"}');
    if (path.endsWith('/repos/orgs/org-other')) return new Response('{}', { status: 404 });
    if ((init?.method ?? 'GET') === 'GET') return new Response('{}', { status: 404 });
    return new Response('{"commit":{"html_url":"http://forge.test/c/1"}}', { status: 201 });
  }) as typeof fetch,
});

async function door(extra: Partial<DescriptionDoor> = {}): Promise<DescriptionDoor> {
  return {
    desk: await desk(),
    asker: OWNER,
    register: [vic, other],
    known: new Set(['vic-plaza', 'orphan', 'other-world']),
    nameOf: (world) => (world === 'vic-plaza' ? 'Vic Plaza' : undefined),
    read: () => FOUND,
    pen: { kind: 'forge', deps: forgeDeps() },
    now: NOW,
    log: quiet,
    ...extra,
  };
}

const post = (data: unknown, type = 'application/json'): Request =>
  new Request('https://numinia.com/api/world-description', {
    method: 'POST',
    headers: { 'content-type': type },
    body: typeof data === 'string' ? data : JSON.stringify(data),
  });
const body = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  world: 'vic-plaza',
  card: { es: 'Nueva.', en: 'New.' },
  description: 'Un texto **nuevo**.',
  ...extra,
});

describe('viewOf', () => {
  it('reads what is there, or an empty description named by the index', async () => {
    const d = await door();
    expect(viewOf(d, 'vic', 'vic-plaza', FOUND)).toEqual({
      world: 'vic-plaza',
      community: 'vic',
      title: 'Vic Plaza',
      card: FOUND.card,
      description: 'Texto.',
      updated: '2026-12-01',
    });
    expect(viewOf(d, 'vic', 'vic-plaza', null)).toMatchObject({
      title: 'Vic Plaza',
      card: { es: '', en: '' },
      description: '',
      updated: '',
    });
    expect(viewOf(d, 'vic', 'orphan', FOUND).title).toBe('Vic Plaza');
    expect(viewOf(d, 'vic', 'orphan', null).title).toBe('');
  });
});

describe('GET: may this session write it', () => {
  it('shows the description to whoever runs the keeper community, and the house', async () => {
    const read = vi.fn(() => FOUND);
    const answered = await answerDescription(await door({ read }), 'vic-plaza');
    expect(answered.status).toBe(200);
    expect(answered.headers.get('cache-control')).toBe('private, no-store');
    expect(await json(answered)).toMatchObject({
      ok: true,
      may: true,
      description: { world: 'vic-plaza', community: 'vic', description: 'Texto.' },
    });
    expect(read).toHaveBeenCalledWith('vic', 'vic-plaza');
    expect(
      await json(await answerDescription(await door({ asker: HOUSE }), 'vic-plaza')),
    ).toMatchObject({
      may: true,
    });
  });

  it('says no — and nothing of the document — to everyone else', async () => {
    const no = { ok: true, may: false };
    expect(await json(await answerDescription(await door({ asker: null }), 'vic-plaza'))).toEqual(
      no,
    );
    expect(await json(await answerDescription(await door(), null))).toEqual(no);
    expect(await json(await answerDescription(await door(), 'Not An Id'))).toEqual(no);
    expect(await json(await answerDescription(await door(), 'nobody-knows'))).toEqual(no);
    expect(
      await json(await answerDescription(await door({ asker: STRANGER }), 'vic-plaza')),
    ).toEqual(no);
    expect(await json(await answerDescription(await door(), 'orphan'))).toEqual(no);
    const elsewhere = await door({ desk: await desk({ 'vic-plaza': 'acc_nobody' }) });
    expect(await json(await answerDescription(elsewhere, 'vic-plaza'))).toEqual(no);
  });

  it('is 503 without a till, and honest when the till fails', async () => {
    expect((await answerDescription(await door({ desk: null }), 'vic-plaza')).status).toBe(503);
    const broken = await door({
      desk: await desk(undefined, {
        homeOf: vi.fn(async () => {
          throw new Error('down');
        }),
      }),
    });
    expect((await answerDescription(broken, 'vic-plaza')).status).toBeGreaterThanOrEqual(500);
  });

  it('knows a keeper by its older team account too', async () => {
    const d = await door({ desk: await desk({ 'other-world': 'acc_t_other' }) });
    expect(
      await json(await answerDescription({ ...d, asker: HOUSE }, 'other-world')),
    ).toMatchObject({
      may: true,
      description: { community: 'other' },
    });
  });
});

describe('POST: write it', () => {
  it('writes the file, and answers the description as it stands, with its html', async () => {
    const response = await answerPutDescription(await door(), post(body()));
    expect(response.status).toBe(200);
    expect(await json(response)).toEqual({
      ok: true,
      commit: 'http://forge.test/c/1',
      description: {
        world: 'vic-plaza',
        community: 'vic',
        title: 'Vic Plaza',
        card: { es: 'Nueva.', en: 'New.' },
        description: 'Un texto **nuevo**.',
        updated: '2026-12-05',
      },
      html: expect.stringContaining('<strong>nuevo</strong>') as unknown,
    });
  });

  it('names the world by its file when the index does not, and by its id when there is no file', async () => {
    const put = async (read: DescriptionDoor['read'], nameOf: DescriptionDoor['nameOf']) =>
      (await json(await answerPutDescription(await door({ read, nameOf }), post(body())))) as {
        description: { title: string };
      };
    expect(
      (
        await put(
          () => FOUND,
          () => undefined,
        )
      ).description.title,
    ).toBe('Vic Plaza');
    expect(
      (
        await put(
          () => null,
          () => undefined,
        )
      ).description.title,
    ).toBe('vic-plaza');
  });

  it('refuses before reading the body when there is no session', async () => {
    expect((await answerPutDescription(await door({ asker: null }), post(body()))).status).toBe(
      403,
    );
  });

  it('refuses what is not JSON or is out of shape', async () => {
    expect((await answerPutDescription(await door(), post(body(), 'text/plain'))).status).toBe(415);
    expect((await answerPutDescription(await door(), post('{nope'))).status).toBe(400);
    const bad = await answerPutDescription(
      await door(),
      post(body({ card: { es: 'x'.repeat(141), en: '' } })),
    );
    expect(bad.status).toBe(400);
    expect(await json(bad)).toMatchObject({ error: 'refused', problem: DESCRIPTION_PROBLEMS.card });
  });

  it('is 503 without a till, 404 for a world nobody knows or keeps, 403 for a stranger', async () => {
    expect((await answerPutDescription(await door({ desk: null }), post(body()))).status).toBe(503);
    expect(
      (await answerPutDescription(await door(), post(body({ world: 'nobody-knows' })))).status,
    ).toBe(404);
    expect((await answerPutDescription(await door(), post(body({ world: 'orphan' })))).status).toBe(
      404,
    );
    const stranger = await answerPutDescription(await door({ asker: STRANGER }), post(body()));
    expect(stranger.status).toBe(403);
    expect(await json(stranger)).toMatchObject({ problem: DESCRIPTION_PROBLEMS.notYours });
    const broken = await door({
      desk: await desk(undefined, {
        homeOf: vi.fn(async () => {
          throw new Error('down');
        }),
      }),
    });
    expect((await answerPutDescription(broken, post(body()))).status).toBeGreaterThanOrEqual(500);
  });

  it('answers a private world the asker may not see exactly like an invented one', async () => {
    const accountId = await communityAccountId('vic');
    const put = async (manage: boolean, world: string) =>
      answerPutDescription(
        await door({
          asker: STRANGER,
          desk: await desk(undefined, {
            homeOf: vi.fn(async () => ({ ok: true, home: { accountId, private: true }, manage })),
          }),
        }),
        post(body({ world })),
      );
    const hidden = await put(false, 'vic-plaza');
    const invented = await put(false, 'nobody-knows');
    expect(hidden.status).toBe(404);
    expect(invented.status).toBe(404);
    expect(await json(hidden)).toEqual(await json(invented));
    // A member who sees it but does not run the community is told why.
    expect((await put(true, 'vic-plaza')).status).toBe(403);
  });

  it('says honestly where it cannot write: no forge 503, production 501, no repository 404', async () => {
    const none: Pen = { kind: 'none' };
    const github: Pen = { kind: 'github' };
    const refused = await answerPutDescription(await door({ pen: none }), post(body()));
    expect(refused.status).toBe(503);
    expect(await json(refused)).toMatchObject({ problem: DESCRIPTION_PROBLEMS.notConfigured });
    const notYet = await answerPutDescription(await door({ pen: github }), post(body()));
    expect(notYet.status).toBe(501);
    expect(await json(notYet)).toMatchObject({ problem: DESCRIPTION_PROBLEMS.notImplemented });
    const d = await door({ desk: await desk({ 'other-world': 'acc_t_other' }), asker: HOUSE });
    const noRepo = await answerPutDescription(d, post(body({ world: 'other-world' })));
    expect(noRepo.status).toBe(404);
    expect(await json(noRepo)).toMatchObject({ problem: DESCRIPTION_PROBLEMS.noArchive });
  });

  it('is 502, told by status alone, when the forge fails', async () => {
    const log = vi.fn();
    const down: Pen = {
      kind: 'forge',
      deps: {
        ...forgeDeps(),
        fetchImpl: (async () => new Response('{}', { status: 500 })) as typeof fetch,
      },
    };
    const failed = await answerPutDescription(await door({ pen: down, log }), post(body()));
    expect(failed.status).toBe(502);
    expect(log).toHaveBeenCalledWith({
      level: 'error',
      kind: 'world-description',
      rule: 'forge',
      status: 500,
    });
    const unreachable: Pen = {
      kind: 'forge',
      deps: {
        ...forgeDeps(),
        fetchImpl: (async () => {
          throw new Error('offline');
        }) as typeof fetch,
      },
    };
    await answerPutDescription(await door({ pen: unreachable, log }), post(body()));
    expect(log).toHaveBeenLastCalledWith({
      level: 'error',
      kind: 'world-description',
      rule: 'forge',
      status: 0,
    });
    const full: Pen = {
      kind: 'forge',
      deps: forgeDeps(),
      disk: {
        base: '/lore',
        remove: async () => undefined,
        write: async () => {
          throw new Error('disk full');
        },
      },
    };
    expect((await answerPutDescription(await door({ pen: full, log }), post(body()))).status).toBe(
      502,
    );
    expect(log).toHaveBeenLastCalledWith({
      level: 'error',
      kind: 'world-description',
      rule: 'forge',
      status: 0,
    });
  });

  it('logs the write, without the text', async () => {
    const log = vi.fn();
    await answerPutDescription(await door({ log }), post(body()));
    expect(log).toHaveBeenCalledWith({
      level: 'info',
      kind: 'world-description',
      action: 'put',
      world: 'vic-plaza',
      community: 'vic',
    });
  });

  it('logs with the default logger when it is not given one', async () => {
    const d = await door();
    Reflect.deleteProperty(d, 'log');
    expect((await answerPutDescription(d, post(body()))).status).toBe(200);
    expect((await answerDescription(d, 'vic-plaza')).status).toBe(200);
  });
});
