/**
 * The strip of each person, kept with the account: the desk read off a
 * binding, the fixture desk, and the route's answers — fail closed: 401,
 * 503, 502, 400 — against a fake desk and the fixture one.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Asker } from '../accounts';
import { NOT_IMPLEMENTED } from '../accounts';
import {
  answerSetStripLayout,
  answerStripLayout,
  boundStripLayout,
  createStripFixtureDesk,
  fixtureStripLayout,
  resetFixtureStripForTests,
  stripLayoutFrom,
  type StripDesk,
} from '../strip-layout';

const WALLET = `0x${'ab'.repeat(20)}`;
const asker: Asker = { wallet: WALLET.toUpperCase().replace('0X', '0x'), house: false };
const other: Asker = { wallet: `0x${'cd'.repeat(20)}`, house: false };
const log = vi.fn();
const LAYOUT = ['a', { folder: 'f-1', name: 'Madrid', items: ['b', 'c'] }];

const post = (body: unknown, type = 'application/json'): Request =>
  new Request('https://numinia.com/api/strip-layout', {
    method: 'POST',
    headers: { 'content-type': type },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const json = async (response: Response): Promise<unknown> => response.json();

afterEach(() => {
  resetFixtureStripForTests();
  log.mockReset();
});

describe('the desk', () => {
  it('is read off a binding that has both RPCs, and only then', async () => {
    expect(boundStripLayout(null)).toBeNull();
    expect(boundStripLayout('till')).toBeNull();
    expect(boundStripLayout({ stripLayout: () => null })).toBeNull();
    const stub = {
      stripLayout: vi.fn(async () => ({ ok: true, layout: null })),
      setStripLayout: vi.fn(async () => ({ ok: true, layout: [] })),
    };
    const desk = boundStripLayout(stub);
    await desk?.stripLayout(WALLET);
    await desk?.setStripLayout(WALLET, []);
    expect(stub.stripLayout).toHaveBeenCalledWith(WALLET);
    expect(stub.setStripLayout).toHaveBeenCalledWith(WALLET, []);
    expect(boundStripLayout(() => null)).toBeNull();
  });

  it('the fixture desk only for a fixture build, one per process', () => {
    expect(stripLayoutFrom({ binding: undefined, dataSource: undefined })).toBeNull();
    expect(stripLayoutFrom({ binding: undefined, dataSource: 'fixture' })).toBe(
      fixtureStripLayout(),
    );
  });
});

describe('GET and POST /api/strip-layout', () => {
  it('401 without a session, 503 without a till', async () => {
    expect((await answerStripLayout(createStripFixtureDesk(), null, log)).status).toBe(401);
    expect((await answerStripLayout(null, asker, log)).status).toBe(503);
    expect((await answerSetStripLayout(createStripFixtureDesk(), null, post({}), log)).status).toBe(
      401,
    );
    expect((await answerSetStripLayout(null, asker, post({}), log)).status).toBe(503);
  });

  it('each wallet keeps its own strip, in lowercase', async () => {
    const desk = createStripFixtureDesk();
    expect(await json(await answerStripLayout(desk, asker, log))).toEqual({ layout: null });
    const saved = await answerSetStripLayout(desk, asker, post({ layout: LAYOUT }), log);
    expect(saved.status).toBe(200);
    expect(await json(saved)).toEqual({ layout: LAYOUT });
    expect(await json(await answerStripLayout(desk, asker, log))).toEqual({ layout: LAYOUT });
    expect(await json(await answerStripLayout(desk, other, log))).toEqual({ layout: null });
  });

  it('400 for a body out of shape, 415 for one that is not JSON', async () => {
    const desk = createStripFixtureDesk();
    expect(
      (await answerSetStripLayout(desk, asker, post({ layout: ['a', 'a'] }), log)).status,
    ).toBe(400);
    expect((await answerSetStripLayout(desk, asker, post('null'), log)).status).toBe(400);
    expect((await answerSetStripLayout(desk, asker, post('x', 'text/plain'), log)).status).toBe(
      415,
    );
  });

  it('503 for a till older than the cut, 502 for one that fails or answers out of shape, 400 for a refusal', async () => {
    const desk = (answer: () => Promise<unknown>): StripDesk => ({
      stripLayout: answer,
      setStripLayout: answer,
    });
    const old = desk(() =>
      Promise.reject(new TypeError(`The desk ${NOT_IMPLEMENTED} "stripLayout".`)),
    );
    expect((await answerStripLayout(old, asker, log)).status).toBe(503);
    expect(
      (
        await answerStripLayout(
          desk(() => Promise.reject(new Error('x'))),
          asker,
          log,
        )
      ).status,
    ).toBe(502);
    expect(
      (
        await answerStripLayout(
          desk(async () => ({ ok: 'yes' })),
          asker,
          log,
        )
      ).status,
    ).toBe(502);
    const refused = desk(async () => ({
      ok: false,
      problems: ['wallet must be a lowercase 0x wallet'],
    }));
    const response = await answerSetStripLayout(refused, asker, post({ layout: [] }), log);
    expect(response.status).toBe(400);
    expect(await json(response)).toEqual({
      error: 'refused',
      problems: ['wallet must be a lowercase 0x wallet'],
    });
  });

  it('a stored strip that no longer reads is as none', async () => {
    const stored: StripDesk = {
      stripLayout: async () => ({ ok: true, layout: ['a', 'a'] }),
      setStripLayout: async () => ({ ok: true, layout: [] }),
    };
    expect(await json(await answerStripLayout(stored, asker, log))).toEqual({ layout: null });
  });
});
