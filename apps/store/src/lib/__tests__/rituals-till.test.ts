/**
 * «Crear → Un encuentro» for real (cut M) at the store: a till row becomes
 * the same `Ritual` the pages read (every locale filled, the status from
 * its dates), files and rows merge by start, what a browser sends is read
 * strictly, and each door turns the till's answer into a status. A till
 * older than the store answers 503.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DESK_METHODS,
  MEANWHILE,
  NOT_IMPLEMENTED,
  type AccountDesk,
  type Asker,
  type DeskCommunityCard,
  type DeskRitual,
} from '../accounts';
import { boundAccounts } from '../accounts-source';
import { icsFeed, type Community, type Ritual } from '../communities';
import { communityAccountId } from '../community-teams';
import {
  RITUAL_NOTE_MAX,
  RITUAL_PROBLEMS,
  RITUAL_TITLE_MAX,
  RITUAL_WHERE_MAX,
  allRituals,
  answerCancelRitual,
  answerCreateRitual,
  answerEditRitual,
  answerRituals,
  isTillRitualId,
  lookUpRitual,
  mayCancelRitual,
  readRitualDraft,
  readRitualNote,
  readTillRitualId,
  ritualFromTill,
  tillRitual,
  readTillRituals,
  tillRituals,
  tillStatus,
} from '../rituals-till';

const HOUSE: Asker = { wallet: `0x${'99'.repeat(20)}`, house: true };
const PABLO: Asker = { wallet: `0x${'AB'.repeat(20)}`, house: false };
const ID = 'rit_0123456789abcdef';
const NOW = Date.parse('2026-10-17T12:00:00.000Z');

const register = [
  { id: 'example-community', name: 'Example Community', visibility: 'public' },
  { id: 'reset', name: 'Reset', visibility: 'public' },
  { id: 'prepared', name: 'Prepared', visibility: 'house' },
] as unknown as readonly Community[];

const quiet = vi.fn();
const json = async (response: Response): Promise<unknown> => response.json();
const post = (body: unknown, type = 'application/json'): Request =>
  new Request('https://numinia.test/api/ritual', {
    method: 'POST',
    headers: { 'content-type': type },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const url = (query = ''): URL => new URL(`https://numinia.test/api/rituals${query}`);

const row: DeskRitual = {
  id: ID,
  communityId: 'example-community',
  title: 'Taller de Hyperfy',
  start: '2026-11-03',
  end: '2026-11-04',
  allDay: true,
  mode: 'in-person',
  where: 'La Nave, Madrid',
  note: 'Trae portátil',
  worldId: null,
  createdBy: PABLO.wallet.toLowerCase(),
  createdAt: '2026-10-17T10:00:00.000Z',
  cancelledAt: null,
};

const DRAFT = {
  communityId: 'example-community',
  title: ' Taller de Hyperfy ',
  start: '2026-11-03',
  mode: 'in-person',
  where: 'La Nave, Madrid',
};

/** Every desk answers for the community cards: none, unless the test files some. */
const deskWith = (methods: Partial<Record<keyof AccountDesk, () => Promise<unknown>>>) =>
  Object.fromEntries(
    Object.entries({
      communityCards: async () => ({ ok: true, cards: [] }),
      closures: async () => ({ ok: true, closures: [] }),
      ...methods,
    }).map(([name, answer]) => [name, vi.fn(answer)]),
  ) as unknown as AccountDesk;

/** A community born on the site: a card in the till and no file in the register. */
const born = (published: boolean): DeskCommunityCard => ({
  communityId: 'born-club',
  name: 'Born Club',
  kind: { es: 'Club', en: 'Club' },
  summary: { es: 'Resumen', en: 'Summary' },
  places: ['online'],
  links: [],
  published,
  editedBy: HOUSE.wallet,
  editedAt: '2026-12-19T09:00:00.000Z',
});

/** The till's two card reads: every card to the house, the published ones to anyone else. */
const cardsFiled =
  (...cards: DeskCommunityCard[]) =>
  async (house?: unknown) => ({
    ok: true,
    cards: cards.filter((card) => house === true || card.published),
  });

const older = (method: string): AccountDesk =>
  deskWith({
    [method]: async () => {
      throw new TypeError(`The desk ${NOT_IMPLEMENTED} "${method}".`);
    },
  } as Partial<Record<keyof AccountDesk, () => Promise<unknown>>>);

// DRAFT is for 2026-11-03: the clock stands before it.
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-10-17T09:30:00.000Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a till id', () => {
  it('is rit_ and 16 hex; a file id is a slug', () => {
    expect(isTillRitualId(ID)).toBe(true);
    expect(isTillRitualId('trg26')).toBe(false);
    expect(readTillRitualId(ID)).toBe(ID);
    for (const value of ['rit_', `${ID}0`, 'RIT_0123456789ABCDEF', 7]) {
      expect(readTillRitualId(value)).toBeUndefined();
    }
  });
});

describe('a till row as a Ritual', () => {
  it('fills every locale with the one text, keeps the dates, names the community as its source', () => {
    const ritual = ritualFromTill(row, 'Example Community', NOW);
    expect(ritual).toEqual({
      id: ID,
      community: 'example-community',
      title: {
        en: 'Taller de Hyperfy',
        es: 'Taller de Hyperfy',
        ja: 'Taller de Hyperfy',
        ko: 'Taller de Hyperfy',
        'pt-br': 'Taller de Hyperfy',
      },
      start: '2026-11-03',
      end: '2026-11-04',
      allDay: true,
      mode: 'in-person',
      status: 'upcoming',
      city: false,
      where: {
        en: 'La Nave, Madrid',
        es: 'La Nave, Madrid',
        ja: 'La Nave, Madrid',
        ko: 'La Nave, Madrid',
        'pt-br': 'La Nave, Madrid',
      },
      programme: undefined,
      note: {
        en: 'Trae portátil',
        es: 'Trae portátil',
        ja: 'Trae portátil',
        ko: 'Trae portátil',
        'pt-br': 'Trae portátil',
      },
      source: { name: 'Example Community', date: '2026-10-17' },
      image: undefined,
    });
    expect(ritualFromTill({ ...row, note: null }, 'Example Community', NOW).note).toBeUndefined();
  });

  it('is upcoming until it is over: the day after its last day, or its end instant', () => {
    expect(
      tillStatus({ end: '2026-11-04', allDay: true }, Date.parse('2026-11-04T23:59:00Z')),
    ).toBe('upcoming');
    expect(
      tillStatus({ end: '2026-11-04', allDay: true }, Date.parse('2026-11-05T00:00:00Z')),
    ).toBe('held');
    const timed = { end: '2026-11-03T20:00:00.000Z', allDay: false };
    expect(tillStatus(timed, Date.parse('2026-11-03T19:59:59Z'))).toBe('upcoming');
    expect(tillStatus(timed, Date.parse('2026-11-03T20:00:00Z'))).toBe('held');
  });

  it('merges files and rows by start, dropping a row of a community the register lacks', () => {
    const file = {
      id: 'trg26',
      community: 'example-community',
      start: '2026-10-22',
      end: '2026-10-24',
      allDay: true,
      status: 'upcoming',
    } as unknown as Ritual;
    const early = { ...row, id: 'rit_00000000000000aa', start: '2026-10-01', end: '2026-10-01' };
    const stray = { ...row, id: 'rit_00000000000000bb', communityId: 'nobody' };
    const merged = allRituals([file], [row, early, stray], register, NOW);
    expect(merged.map((ritual) => ritual.id)).toEqual([early.id, 'trg26', ID]);
    expect(allRituals([], [], register, NOW)).toEqual([]);
  });

  it('counts an encounter once when a file and a row share its id, keeping the file', () => {
    const file = {
      id: ID,
      community: 'example-community',
      start: '2026-10-22',
      end: '2026-10-22',
      allDay: true,
      status: 'upcoming',
    } as unknown as Ritual;
    const merged = allRituals([file, file], [row, row], register, NOW);
    expect(merged).toEqual([file]);
    expect(merged[0]).toBe(file);
    expect(allRituals([file], [row], register, NOW)).toEqual([file]);
  });

  it('feeds one complete calendar: files and city rows, each UID once, none when both are empty', () => {
    const file = {
      id: 'trg26',
      community: 'example-community',
      title: { en: 'File', es: 'Archivo' },
      where: { en: 'Here', es: 'Aquí' },
      start: '2026-10-22',
      end: '2026-10-22',
      allDay: true,
      status: 'upcoming',
    } as unknown as Ritual;
    const options = { name: 'Numinia', site: 'https://numinia.com', locale: 'en', stamp: NOW };
    const full = icsFeed(allRituals([file], [row, row], register, NOW), register, options);
    const uids = full.split('\r\n').filter((line) => line.startsWith('UID:'));
    expect(uids).toContain('UID:trg26@numinia.com');
    expect(uids).toContain(`UID:${ID}@numinia.com`);
    expect(uids.filter((uid) => uid === `UID:${ID}@numinia.com`)).toHaveLength(1);
    const empty = icsFeed(allRituals([], [], register, NOW), register, options);
    expect(empty).not.toContain('BEGIN:VEVENT');
    expect(empty.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(empty.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});

describe('reading what a browser sends', () => {
  it('reads the note: nothing is null, blank is null, 600 clean characters at most', () => {
    expect(readRitualNote(undefined)).toBeNull();
    expect(readRitualNote(null)).toBeNull();
    expect(readRitualNote('  ')).toBeNull();
    expect(readRitualNote(' Trae portátil ')).toBe('Trae portátil');
    expect(readRitualNote('a'.repeat(RITUAL_NOTE_MAX))).toHaveLength(RITUAL_NOTE_MAX);
    expect(readRitualNote('a'.repeat(RITUAL_NOTE_MAX + 1))).toBeUndefined();
    expect(readRitualNote('a\nb')).toBeUndefined();
    expect(readRitualNote(4)).toBeUndefined();
  });

  it('reads a draft whole: trimmed, the end optional, the world optional, nothing extra', () => {
    expect(readRitualDraft(DRAFT)).toEqual({
      communityId: 'example-community',
      title: 'Taller de Hyperfy',
      start: '2026-11-03',
      end: null,
      mode: 'in-person',
      where: 'La Nave, Madrid',
      note: null,
      worldId: null,
    });
    expect(
      readRitualDraft({
        ...DRAFT,
        start: '2026-11-03T18:00:00.000Z',
        end: '2026-11-03T20:00:00.000Z',
        mode: 'online',
        note: ' En la sede ',
        worldId: 'sede-example-community',
      }),
    ).toMatchObject({
      start: '2026-11-03T18:00:00.000Z',
      end: '2026-11-03T20:00:00.000Z',
      mode: 'online',
      note: 'En la sede',
      worldId: 'sede-example-community',
    });
    expect(readRitualDraft({ ...DRAFT, end: '2026-11-05', worldId: null })).toMatchObject({
      end: '2026-11-05',
      worldId: null,
    });
    const bad: unknown[] = [
      null,
      [],
      'draft',
      { ...DRAFT, extra: 1 },
      { ...DRAFT, communityId: 'Numen' },
      { ...DRAFT, title: '' },
      { ...DRAFT, title: 'a'.repeat(RITUAL_TITLE_MAX + 1) },
      { ...DRAFT, start: undefined },
      { ...DRAFT, start: 'mañana' },
      { ...DRAFT, start: '2026-13-40' },
      { ...DRAFT, start: '2026-11-03T25:00:00.000Z' },
      { ...DRAFT, end: 7 },
      { ...DRAFT, end: '2026-11-02' },
      { ...DRAFT, end: '2026-11-03T18:00:00.000Z' },
      { ...DRAFT, start: '2026-11-03T18:00:00.000Z', end: '2026-11-04' },
      { ...DRAFT, start: '2026-11-03T18:00:00.000Z', end: '2026-11-03T17:00:00.000Z' },
      { ...DRAFT, start: '2026-11-03T18:00:00.000Z', end: '2026-11-03T99:00:00.000Z' },
      { ...DRAFT, mode: 'presencial' },
      { ...DRAFT, where: 'a'.repeat(RITUAL_WHERE_MAX + 1) },
      { ...DRAFT, note: 'a'.repeat(RITUAL_NOTE_MAX + 1) },
      { ...DRAFT, worldId: 'Sede' },
      { ...DRAFT, worldId: 3 },
    ];
    for (const day of ['2027-02-30', '2027-02-30T10:00:00.000Z'])
      expect(readRitualDraft({ ...DRAFT, start: day, end: null }), day).toBeNull();
    for (const value of bad) expect(readRitualDraft(value), JSON.stringify(value)).toBeNull();
  });
});

describe('POST /api/ritual', () => {
  it('refuses a date already over, the zone of its instant counted', async () => {
    const desk = deskWith({ createRitual: async () => ({ ok: true, ritual: row }) });
    const send = async (start: string, end: string | null = null) =>
      answerCreateRitual(desk, HOUSE, register, post({ ...DRAFT, start, end }), quiet);
    for (const start of ['2025-02-02', '2026-10-15', '2026-10-17T09:29:00.000Z']) {
      const response = await send(start);
      expect(response.status, start).toBe(400);
      expect(await json(response)).toEqual({ error: 'past' });
    }
    expect(desk.createRitual).not.toHaveBeenCalled();
    // Yesterday is still today west of UTC; a timed one still running is not over.
    expect((await send('2026-10-16')).status).toBe(200);
    expect((await send('2026-10-17T09:00:00.000Z', '2026-10-17T10:00:00.000Z')).status).toBe(200);
  });

  it('asks for a session, a JSON body in shape, a community of the register, and a till', async () => {
    expect((await answerCreateRitual(null, null, register, post(DRAFT), quiet)).status).toBe(401);
    expect(
      (await answerCreateRitual(null, PABLO, register, post('x', 'text/plain'), quiet)).status,
    ).toBe(415);
    const shapeless = await answerCreateRitual(null, PABLO, register, post({ title: 'x' }), quiet);
    expect(shapeless.status).toBe(400);
    expect(await json(shapeless)).toEqual({ error: RITUAL_PROBLEMS.draft });
    const stray = await answerCreateRitual(
      null,
      PABLO,
      register,
      post({ ...DRAFT, communityId: 'nobody' }),
      quiet,
    );
    expect(stray.status).toBe(404);
    expect((await answerCreateRitual(null, PABLO, register, post(DRAFT), quiet)).status).toBe(503);
    expect(
      (await answerCreateRitual(older('createRitual'), PABLO, register, post(DRAFT), quiet)).status,
    ).toBe(503);
  });

  it('publishes as the session’s wallet, lowercased, with the house flag, and logs the community', async () => {
    const log = vi.fn();
    const desk = deskWith({ createRitual: async () => ({ ok: true, ritual: row }) });
    const response = await answerCreateRitual(desk, HOUSE, register, post(DRAFT), log);
    expect(response.status).toBe(200);
    expect(await json(response)).toEqual({ ok: true, ritual: row });
    expect(desk.createRitual).toHaveBeenCalledWith(
      HOUSE.wallet.toLowerCase(),
      {
        communityId: 'example-community',
        title: 'Taller de Hyperfy',
        start: '2026-11-03',
        end: null,
        mode: 'in-person',
        where: 'La Nave, Madrid',
        note: null,
        worldId: null,
      },
      true,
    );
    expect(log).toHaveBeenCalledWith({
      level: 'info',
      kind: 'ritual',
      action: 'created',
      community: 'example-community',
    });
  });

  it('turns the till’s refusals into statuses: 403 the door, 400 the rest; an odd answer is 502', async () => {
    const refusing = (problem: string) =>
      deskWith({ createRitual: async () => ({ ok: false, problems: [problem] }) });
    for (const [problem, status] of [
      [RITUAL_PROBLEMS.notAllowed, 403],
      [RITUAL_PROBLEMS.noOrganization, 403],
      ['title must be text', 400],
    ] as const) {
      const response = await answerCreateRitual(
        refusing(problem),
        PABLO,
        register,
        post(DRAFT),
        quiet,
      );
      expect(response.status).toBe(status);
      expect(await json(response)).toEqual({ error: 'refused', problems: [problem] });
    }
    const odd = deskWith({ createRitual: async () => ({ ok: true }) });
    expect((await answerCreateRitual(odd, PABLO, register, post(DRAFT), quiet)).status).toBe(502);
  });
});

describe('a community born on the site', () => {
  const draft = { ...DRAFT, communityId: 'born-club' };
  const own = { ...row, id: 'rit_00000000000000dd', communityId: 'born-club' };
  const tillWith = (card: DeskCommunityCard) =>
    deskWith({
      communityCards: cardsFiled(card),
      createRitual: async () => ({ ok: true, ritual: own }),
      ritualsOf: async () => ({ ok: true, rituals: [row, own] }),
    });
  const listed = async (desk: AccountDesk): Promise<string[]> => {
    const response = await answerRituals(desk, register, url('?upcoming=1'), quiet);
    const body = (await response.json()) as { rituals: { communityName: string }[] };
    return body.rituals.map(({ communityName }) => communityName);
  };

  it('publishes an encounter and lists it once its card is published', async () => {
    const desk = tillWith(born(true));
    const response = await answerCreateRitual(desk, PABLO, register, post(draft), quiet);
    expect(response.status).toBe(200);
    expect(await json(response)).toEqual({ ok: true, ritual: own });
    expect(await listed(desk)).toEqual(['Example Community', 'Born Club']);
  });

  it('while not published it gets no encounter and none of its rows is listed', async () => {
    const desk = tillWith(born(false));
    const response = await answerCreateRitual(desk, PABLO, register, post(draft), quiet);
    expect(response.status).toBe(404);
    expect(desk.createRitual).not.toHaveBeenCalled();
    expect(await listed(desk)).toEqual(['Example Community']);
  });

  it('negative: cards that cannot be read publish nothing and list nothing', async () => {
    const desk = deskWith({
      communityCards: async () => {
        throw new Error('down');
      },
      createRitual: async () => ({ ok: true, ritual: own }),
      ritualsOf: async () => ({ ok: true, rituals: [row, own] }),
    });
    expect((await answerCreateRitual(desk, PABLO, register, post(draft), quiet)).status).toBe(502);
    expect(desk.createRitual).not.toHaveBeenCalled();
    expect((await answerRituals(desk, register, url(), quiet)).status).toBe(502);
  });
});

describe('PATCH /api/ritual', () => {
  const edit = {
    ritualId: ID,
    communityId: row.communityId,
    title: 'Updated',
    start: '2031-02-01',
    end: '2031-02-02',
  };
  const updated = { ...row, title: edit.title, start: edit.start, end: edit.end };
  const patch = (body: unknown, type = 'application/json') =>
    new Request('https://numinia.test/api/ritual', {
      method: 'PATCH',
      headers: { 'content-type': type },
      body: JSON.stringify(body),
    });
  const submit = (desk: AccountDesk | null, body: unknown = edit) =>
    answerEditRitual(desk, PABLO, register, patch(body), quiet);

  it('edits as the session’s wallet, never creates, and logs the community', async () => {
    const log = vi.fn();
    const desk = deskWith({
      editRitual: async () => ({ ok: true, ritual: updated }),
      createRitual: async () => ({ ok: true, ritual: updated }),
    });
    const response = await answerEditRitual(
      desk,
      PABLO,
      register,
      patch({ ...edit, title: ' Updated ' }),
      log,
    );
    expect(await json(response)).toEqual({ ok: true, ritual: updated });
    expect(desk.editRitual).toHaveBeenCalledWith(PABLO.wallet.toLowerCase(), edit, false);
    expect(desk.createRitual).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith({
      level: 'info',
      kind: 'ritual',
      action: 'edited',
      community: 'example-community',
    });
  });

  it('asks for a session, the five fields in shape, and a till that can edit', async () => {
    const desk = deskWith({ editRitual: async () => ({ ok: true, ritual: updated }) });
    expect((await answerEditRitual(desk, null, register, patch(edit), quiet)).status).toBe(401);
    expect(
      (await answerEditRitual(desk, PABLO, register, patch(edit, 'text/plain'), quiet)).status,
    ).toBe(415);
    for (const body of [
      null,
      [],
      { ...edit, ritualId: 'trg26' },
      { ...edit, communityId: '-' },
      { ...edit, house: true },
      { ...edit, title: ' ' },
      { ...edit, end: null },
      { ...edit, end: '2031-02-31' },
      { ...edit, start: '2031-02-03' },
      { ...edit, start: '2031-02-31T12:00:00.000Z', end: '2031-03-04T12:00:00.000Z' },
      // Hour 24 parses as the next day, so it does not read back as it was written.
      { ...edit, start: '2031-02-01T24:00:00.000Z', end: '2031-02-04T12:00:00.000Z' },
    ]) {
      const response = await submit(desk, body);
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(await json(response)).toEqual({ error: RITUAL_PROBLEMS.edit });
    }
    expect(desk.editRitual).not.toHaveBeenCalled();
    expect((await submit(null)).status).toBe(503);
    expect((await submit(older('editRitual'))).status).toBe(503);
  });

  it('turns the till’s refusals into statuses; a reply that is not the change asked is 502', async () => {
    const answering = (answer: unknown) => deskWith({ editRitual: async () => answer });
    for (const [problem, status] of [
      [RITUAL_PROBLEMS.notAllowed, 403],
      [RITUAL_PROBLEMS.noSuchRitual, 404],
      [RITUAL_PROBLEMS.cancelled, 409],
      [MEANWHILE, 409],
    ] as const) {
      const response = await submit(answering({ ok: false, problems: [problem] }));
      expect(response.status).toBe(status);
      expect(await json(response)).toEqual({ error: 'refused', problems: [problem] });
    }
    for (const mismatch of [
      { id: 'rit_00000000000000aa' },
      { communityId: 'reset' },
      { cancelledAt: '2026-10-18T10:00:00.000Z' },
      { title: 'Other' },
      { start: row.start },
      { end: row.end },
      { allDay: false },
    ]) {
      const ritual = { ...updated, ...mismatch };
      expect((await submit(answering({ ok: true, ritual }))).status).toBe(502);
    }
    expect((await submit(answering({ ok: true }))).status).toBe(502);
  });

  it('a till older than editing refuses it and one that has it gets the call', async () => {
    const without = boundAccounts({ ...oldBinding(), editRitual: undefined });
    expect(without).not.toBeNull();
    await expect(without?.editRitual(PABLO.wallet, edit, false)).rejects.toThrow(
      /does not implement/,
    );
    const editRitual = vi.fn(async () => ({ ok: true, ritual: updated }));
    await boundAccounts({ ...oldBinding(), editRitual })?.editRitual(PABLO.wallet, edit, true);
    expect(editRitual).toHaveBeenCalledWith(PABLO.wallet, edit, true);
  });
});

describe('POST /api/ritual/cancel', () => {
  it('asks for a session, `{ ritualId }` alone, and a till', async () => {
    expect((await answerCancelRitual(null, null, post({ ritualId: ID }), quiet)).status).toBe(401);
    expect((await answerCancelRitual(null, PABLO, post('x', 'text/plain'), quiet)).status).toBe(
      415,
    );
    for (const body of [null, [], { ritualId: 'trg26' }, { ritualId: ID, more: 1 }]) {
      expect((await answerCancelRitual(null, PABLO, post(body), quiet)).status).toBe(400);
    }
    expect((await answerCancelRitual(null, PABLO, post({ ritualId: ID }), quiet)).status).toBe(503);
    expect(
      (await answerCancelRitual(older('cancelRitual'), PABLO, post({ ritualId: ID }), quiet))
        .status,
    ).toBe(503);
  });

  it('cancels as the session’s wallet and logs; 404 for none, 409 for one cancelled already', async () => {
    const log = vi.fn();
    const cancelled = { ...row, cancelledAt: '2026-10-18T10:00:00.000Z' };
    const desk = deskWith({ cancelRitual: async () => ({ ok: true, ritual: cancelled }) });
    const response = await answerCancelRitual(desk, PABLO, post({ ritualId: ID }), log);
    expect(await json(response)).toEqual({ ok: true, ritual: cancelled });
    expect(desk.cancelRitual).toHaveBeenCalledWith(PABLO.wallet.toLowerCase(), ID, false);
    expect(log).toHaveBeenCalledWith({
      level: 'info',
      kind: 'ritual',
      action: 'cancelled',
      community: 'example-community',
    });
    for (const [problem, status] of [
      [RITUAL_PROBLEMS.noSuchRitual, 404],
      [RITUAL_PROBLEMS.cancelled, 409],
      [RITUAL_PROBLEMS.notAllowed, 403],
    ] as const) {
      const refusing = deskWith({ cancelRitual: async () => ({ ok: false, problems: [problem] }) });
      expect(
        (await answerCancelRitual(refusing, PABLO, post({ ritualId: ID }), quiet)).status,
      ).toBe(status);
    }
  });
});

describe('GET /api/rituals', () => {
  it('lists publicly, cached a minute, each row with its community’s name; a stray row is dropped', async () => {
    const stray = { ...row, id: 'rit_00000000000000bb', communityId: 'nobody' };
    const desk = deskWith({ ritualsOf: async () => ({ ok: true, rituals: [row, stray] }) });
    const response = await answerRituals(desk, register, url('?upcoming=1'), quiet);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    const { createdBy: _by, ...shown } = row;
    expect(await json(response)).toEqual({
      ok: true,
      rituals: [{ ...shown, communityName: 'Example Community' }],
    });
    expect(desk.ritualsOf).toHaveBeenCalledWith(null, true);
    await answerRituals(desk, register, url('?comunidad=example-community,reset'), quiet);
    expect(desk.ritualsOf).toHaveBeenLastCalledWith(['example-community', 'reset'], false);
  });

  it('leaves out the encounters of a community that is not published, asked for by name or not', async () => {
    const hidden = { ...row, id: 'rit_00000000000000cc', communityId: 'prepared' };
    const desk = deskWith({ ritualsOf: async () => ({ ok: true, rituals: [row, hidden] }) });
    for (const query of ['?upcoming=1', '?comunidad=prepared,example-community']) {
      const body = (await json(await answerRituals(desk, register, url(query), quiet))) as {
        rituals: { id: string }[];
      };
      expect(body.rituals.map(({ id }) => id)).toEqual([ID]);
    }
  });

  it('never says which account wrote an encounter', async () => {
    const desk = deskWith({ ritualsOf: async () => ({ ok: true, rituals: [row] }) });
    const text = await (await answerRituals(desk, register, url(), quiet)).text();
    expect(text).toContain(ID);
    expect(text).not.toContain('createdBy');
    expect(text).not.toContain(row.createdBy);
  });

  it('refuses malformed community ids, says 503 without a till, passes the till’s refusal on', async () => {
    expect((await answerRituals(null, register, url('?comunidad=Numen'), quiet)).status).toBe(400);
    expect((await answerRituals(null, register, url(), quiet)).status).toBe(503);
    expect((await answerRituals(older('ritualsOf'), register, url(), quiet)).status).toBe(503);
    const refusing = deskWith({ ritualsOf: async () => ({ ok: false, problems: ['x'] }) });
    expect((await answerRituals(refusing, register, url(), quiet)).status).toBe(400);
  });
});

describe('the rows for a page rendered on demand', () => {
  it('reads one encounter, or null when the till lacks it, is not there, or refuses', async () => {
    expect(await tillRitual(null, ID, quiet)).toBeNull();
    const desk = deskWith({ ritual: async () => ({ ok: true, ritual: row }) });
    expect(await tillRitual(desk, ID, quiet)).toEqual(row);
    const none = deskWith({ ritual: async () => ({ ok: true, ritual: null }) });
    expect(await tillRitual(none, ID, quiet)).toBeNull();
    const refusing = deskWith({ ritual: async () => ({ ok: false, problems: ['x'] }) });
    expect(await tillRitual(refusing, ID, quiet)).toBeNull();
    expect(await tillRitual(older('ritual'), ID, quiet)).toBeNull();
  });

  it('says an encounter is missing only when the till says so', async () => {
    const desk = deskWith({ ritual: async () => ({ ok: true, ritual: row }) });
    expect(await lookUpRitual(desk, ID, quiet)).toEqual({ state: 'found', ritual: row });
    const none = deskWith({ ritual: async () => ({ ok: true, ritual: null }) });
    expect(await lookUpRitual(none, ID, quiet)).toEqual({ state: 'missing' });
    // No till id has this shape, so no till needs asking.
    expect(await lookUpRitual(none, 'rit_nope', quiet)).toEqual({ state: 'missing' });
    expect(await lookUpRitual(null, 'rit_nope', quiet)).toEqual({ state: 'missing' });
  });

  it('negative: a till that cannot be reached, fails or refuses is not «no such encounter»', async () => {
    const failing = deskWith({
      ritual: async () => {
        throw new Error('down');
      },
    });
    const refusing = deskWith({ ritual: async () => ({ ok: false, problems: ['x'] }) });
    const odd = deskWith({ ritual: async () => 'odd' });
    for (const desk of [null, failing, refusing, odd, older('ritual')]) {
      expect(await lookUpRitual(desk, ID, quiet)).toEqual({ state: 'unreachable' });
    }
  });

  it('reads the list, or nothing when the till is not there or refuses', async () => {
    expect(await tillRituals(null, null, true, [], null, quiet)).toEqual([]);
    const desk = deskWith({ ritualsOf: async () => ({ ok: true, rituals: [row] }) });
    expect(await tillRituals(desk, ['example-community'], false, [], null, quiet)).toEqual([row]);
    expect(desk.ritualsOf).toHaveBeenCalledWith(['example-community'], false);
    const refusing = deskWith({ ritualsOf: async () => ({ ok: false, problems: ['x'] }) });
    expect(await tillRituals(refusing, null, true, [], null, quiet)).toEqual([]);
  });

  it('an exact count tells no encounters from no reliable answer', async () => {
    const none = deskWith({ ritualsOf: async () => ({ ok: true, rituals: [] }) });
    expect(await readTillRituals(none, null, true, [], null, quiet)).toEqual([]);
    const refusing = deskWith({ ritualsOf: async () => ({ ok: false, problems: ['x'] }) });
    expect(await readTillRituals(refusing, null, true, [], null, quiet)).toBeNull();
  });
});

/** A bound till with every method a desk needs but this cut's four. */
const oldBinding = (): Record<string, unknown> =>
  Object.fromEntries(
    DESK_METHODS.filter(
      (method) => !['createRitual', 'cancelRitual', 'ritualsOf', 'ritual'].includes(method),
    ).map((method) => [method, vi.fn()]),
  );

describe('a till older than the store (boundAccounts)', () => {
  it('is still a desk without the four methods, and passes each through to a till that has them', async () => {
    const old = boundAccounts(oldBinding());
    expect(old).not.toBeNull();
    const draft = readRitualDraft(DRAFT);
    if (draft === null) throw new Error('the draft reads');
    await expect(old?.createRitual(PABLO.wallet, draft)).rejects.toThrow(/does not implement/);
    await expect(old?.cancelRitual(PABLO.wallet, ID)).rejects.toThrow(/does not implement/);
    await expect(old?.ritualsOf(null, true)).rejects.toThrow(/does not implement/);
    await expect(old?.ritual(ID)).rejects.toThrow(/does not implement/);
    const createRitual = vi.fn(async () => ({ ok: true, ritual: row }));
    const cancelRitual = vi.fn(async () => ({ ok: true, ritual: row }));
    const ritualsOf = vi.fn(async () => ({ ok: true, rituals: [row] }));
    const ritual = vi.fn(async () => ({ ok: true, ritual: row }));
    const desk = boundAccounts({ ...oldBinding(), createRitual, cancelRitual, ritualsOf, ritual });
    await desk?.createRitual(PABLO.wallet, draft, false);
    expect(createRitual).toHaveBeenCalledWith(PABLO.wallet, draft, false);
    await desk?.cancelRitual(PABLO.wallet, ID, true);
    expect(cancelRitual).toHaveBeenCalledWith(PABLO.wallet, ID, true);
    await desk?.ritualsOf(['example-community'], true);
    expect(ritualsOf).toHaveBeenCalledWith(['example-community'], true);
    await desk?.ritual(ID);
    expect(ritual).toHaveBeenCalledWith(ID);
  });
});

describe('mayCancelRitual: «cancel» is offered to exactly those the till accepts', () => {
  const ADMIN: Asker = { wallet: `0x${'CD'.repeat(20)}`, house: false };
  const MEMBER: Asker = { wallet: `0x${'ef'.repeat(20)}`, house: false };
  const STRANGER: Asker = { wallet: `0x${'12'.repeat(20)}`, house: false };

  /** The till's `access`: what each wallet holds; the house where the organization lets it in. */
  const till = (houseLetIn = true) => {
    const held: Readonly<Record<string, readonly string[]>> = {
      [ADMIN.wallet.toLowerCase()]: ['administrator', 'view-balance'],
      [PABLO.wallet.toLowerCase()]: ['view-balance'],
      [MEMBER.wallet]: ['view-balance'],
    };
    const access = vi.fn(async (wallet: string, _account: string, house: boolean) => {
      const permissions = house && houseLetIn ? ['administrator'] : held[wallet];
      return permissions === undefined
        ? { ok: false, problems: ['not a member of that organization'] }
        : { ok: true, permissions };
    });
    return { desk: { access } as unknown as AccountDesk, access };
  };

  it('offers it to an administrator who did not create it, asking about the organization the till reads', async () => {
    const { desk, access } = till();
    await expect(mayCancelRitual(desk, ADMIN, row, quiet)).resolves.toBe(true);
    expect(access).toHaveBeenCalledWith(
      ADMIN.wallet.toLowerCase(),
      await communityAccountId(row.communityId),
      false,
    );
  });

  it('does not offer it to its creator who is no longer an administrator', async () => {
    await expect(mayCancelRitual(till().desk, PABLO, row, quiet)).resolves.toBe(false);
  });

  it('does not offer it to a plain member, nor to a stranger', async () => {
    await expect(mayCancelRitual(till().desk, MEMBER, row, quiet)).resolves.toBe(false);
    await expect(mayCancelRitual(till().desk, STRANGER, row, quiet)).resolves.toBe(false);
  });

  it('offers it to the house only where the organization lets the house in', async () => {
    await expect(mayCancelRitual(till(true).desk, HOUSE, row, quiet)).resolves.toBe(true);
    await expect(mayCancelRitual(till(false).desk, HOUSE, row, quiet)).resolves.toBe(false);
  });

  it('does not offer it without a session, and asks the till nothing', async () => {
    const { desk, access } = till();
    await expect(mayCancelRitual(desk, null, row, quiet)).resolves.toBe(false);
    expect(access).not.toHaveBeenCalled();
  });

  it('asks nothing about an encounter cancelled already (a house read is logged by the till)', async () => {
    const { desk, access } = till();
    const gone = { ...row, cancelledAt: '2026-10-18T10:00:00.000Z' };
    await expect(mayCancelRitual(desk, HOUSE, gone, quiet)).resolves.toBe(false);
    expect(access).not.toHaveBeenCalled();
  });

  it('does not offer it when the till cannot say', async () => {
    const down = deskWith({
      access: async () => {
        throw new Error('down');
      },
    });
    const odd = deskWith({ access: async () => ({ ok: true }) });
    for (const desk of [null, down, odd, older('access')]) {
      await expect(mayCancelRitual(desk, ADMIN, row, quiet)).resolves.toBe(false);
    }
  });
});

describe('a retired or closed community of the file register', () => {
  const card = (communityId: string, published: boolean): DeskCommunityCard => ({
    ...born(published),
    communityId,
  });
  const closures =
    (communityId: string, state = 'trash') =>
    async () => ({
      ok: true,
      closures: [
        {
          communityId,
          accountId: null,
          state,
          requestedAt: '2026-12-19T09:00:00.000Z',
          restoreUntil: '2027-01-19T09:00:00.000Z',
          booksLockedUntil: null,
          refunds: [],
        },
      ],
    });
  const tillOf = (methods: Partial<Record<keyof AccountDesk, () => Promise<unknown>>>) =>
    deskWith({
      createRitual: async () => ({ ok: true, ritual: row }),
      editRitual: async () => ({ ok: true, ritual: row }),
      ...methods,
    });
  const edit = {
    communityId: 'example-community',
    ritualId: ID,
    title: row.title,
    start: row.start,
    end: '2026-11-04',
  };
  const change = (body: unknown = edit): Request =>
    new Request('https://numinia.test/api/ritual', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const both = async (desk: AccountDesk, asker: Asker = PABLO): Promise<number[]> => [
    (await answerCreateRitual(desk, asker, register, post(DRAFT), quiet)).status,
    (await answerEditRitual(desk, asker, register, change(), quiet)).status,
  ];
  const untouched = (desk: AccountDesk) => {
    expect(desk.createRitual).not.toHaveBeenCalled();
    expect(desk.editRitual).not.toHaveBeenCalled();
  };

  it('gets no new encounter and no change once its card withdraws it, whoever asks', async () => {
    for (const asker of [PABLO, HOUSE]) {
      const desk = tillOf({ communityCards: cardsFiled(card('example-community', false)) });
      expect(await both(desk, asker)).toEqual([404, 404]);
      untouched(desk);
    }
  });

  it('gets none once closed', async () => {
    const desk = tillOf({ closures: closures('example-community') });
    expect(await both(desk)).toEqual([404, 404]);
    untouched(desk);
  });

  it('writes again once restored', async () => {
    const desk = tillOf({ closures: closures('example-community', 'restored') });
    expect(await both(desk)).toEqual([200, 200]);
  });

  it('keeps the owner’s rules for one still in preparation, but not once closed', async () => {
    const prepared = { ...DRAFT, communityId: 'prepared' };
    const open = tillOf({ communityCards: cardsFiled(card('prepared', false)) });
    expect((await answerCreateRitual(open, PABLO, register, post(prepared), quiet)).status).toBe(
      200,
    );
    const shut = tillOf({ closures: closures('prepared') });
    expect((await answerCreateRitual(shut, PABLO, register, post(prepared), quiet)).status).toBe(
      404,
    );
    untouched(shut);
  });

  it('keeps that rule with a till older than the cards', async () => {
    const desk = tillOf({
      communityCards: async () => {
        throw new TypeError(`The desk ${NOT_IMPLEMENTED} "communityCards".`);
      },
    });
    const prepared = { ...DRAFT, communityId: 'prepared' };
    expect((await answerCreateRitual(desk, PABLO, register, post(prepared), quiet)).status).toBe(
      200,
    );
  });

  it('negative: nothing is written while the closures cannot be read', async () => {
    const desk = tillOf({
      closures: async () => {
        throw new Error('down');
      },
    });
    expect(await both(desk)).toEqual([502, 502]);
    untouched(desk);
  });
});
