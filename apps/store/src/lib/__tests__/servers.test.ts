import { describe, expect, it } from 'vitest';
import { SERVER_FACTS, serverCards, serverSearch, worldsThatFit } from '../servers';
import type { MachineSummary, WorldRow } from '../worlds';

const machine = (alias: string, over: Partial<MachineSummary> = {}): MachineSummary =>
  ({
    alias,
    open: true,
    reason: null,
    heartbeat: null,
    listens: [],
    recipe: null,
    imports: null,
    updates: false,
    versions: null,
    ...over,
  }) as MachineSummary;

const row = (id: string, server: string | null, over: Partial<WorldRow> = {}): WorldRow =>
  ({
    id,
    title: id.toUpperCase(),
    cover: null,
    missingCard: false,
    status: 'running',
    probe: { ok: true, users: 2, ais: null, uptime: 1 },
    phase: null,
    order: null,
    legacy: null,
    place: server === null ? null : { server, domain: `${id}.example` },
    upload: null,
    ...over,
  }) as WorldRow;

describe('serverCards', () => {
  it('puts each world inside the server it lives on, the fleet first and the hand-run servers after', () => {
    const cards = serverCards(
      [machine('one'), machine('two', { open: false, reason: 'timeout' })],
      [row('a', 'one'), row('b', 'old'), row('c', 'one'), row('d', 'old'), row('lost', null)],
    );
    expect(
      cards.map((card) => [card.id, card.state, card.worlds.map((world) => world.id)]),
    ).toEqual([
      ['one', 'open', ['a', 'c']],
      ['two', 'closed', []],
      ['old', 'hand', ['b', 'd']],
    ]);
    expect(cards[1]?.reason).toBe('timeout');
    expect(cards[2]?.reason).toBeNull();
  });

  it('counts the people inside over the worlds that answered', () => {
    const [card] = serverCards(
      [machine('one')],
      [
        row('a', 'one'),
        row('b', 'one', { probe: { ok: false, reason: 'timeout' } }),
        row('c', 'one', { probe: null }),
      ],
    );
    expect(card?.people).toBe(2);
    expect(card?.worlds.map((world) => world.people)).toEqual([2, null, null]);
    expect(card?.worlds[0]).toEqual({
      id: 'a',
      title: 'A',
      domain: 'a.example',
      status: 'running',
      people: 2,
      ais: null,
      memoryGb: 0,
      cpus: 0,
    });
  });

  it('names the engines a machine runs, Hyperfy alone when its door names none, and none for a hand-run server', () => {
    const cards = serverCards(
      [machine('one'), machine('two', { engines: ['numinia-hyperfy2', 'numinia-engine'] })],
      [row('b', 'old')],
    );
    expect(cards[0]?.engines).toEqual(['Hyperfy']);
    expect(cards[1]?.engines).toHaveLength(2);
    expect(cards[2]?.engines).toEqual([]);
  });
});

describe('what a server says of itself and what is written of it', () => {
  it('carries its disk, how many of its worlds run, and the facts written by hand', () => {
    const facts = {
      one: {
        provider: 'OVH',
        country: 'FR',
        model: 'VPS-3',
        vcores: 6,
        ramGb: 12,
        eurMonth: 12.24,
        renewsOn: '2027-01-15',
      },
    };
    const cards = serverCards(
      [machine('one', { disk: { freeBytes: 5, totalBytes: 40 } }), machine('two')],
      [row('a', 'one'), row('b', 'one', { status: 'stopped' }), row('c', 'old')],
      facts,
    );
    expect(cards[0]).toMatchObject({
      running: 1,
      disk: { freeBytes: 5, totalBytes: 40 },
      facts: facts.one,
      fits: 5,
    });
    expect(cards[1]).toMatchObject({ running: 0, disk: null, fits: null });
    expect(cards[1]?.facts.provider).toBeNull();
    expect(cards[2]).toMatchObject({ running: 1, disk: null, fits: null });
  });

  it('knows who rents out each of the house servers, and guesses no model or price', () => {
    const [card] = serverCards([machine('open-1')], []);
    expect(card?.facts).toEqual(SERVER_FACTS['open-1']);
    expect(card?.facts.provider).toBe('OVH');
    expect(Object.values(SERVER_FACTS).every((own) => own.eurMonth === null)).toBe(true);
  });

  it('adds up what its running worlds reserve by their orders, and the AIs inside', () => {
    const order = (memory: string, cpus: string) =>
      ({ limits: { memory, cpus } }) as WorldRow['order'];
    const [card] = serverCards(
      [machine('one')],
      [
        row('a', 'one', {
          order: order('2g', '1.5'),
          probe: { ok: true, users: 0, ais: 15, uptime: 1, commit: null },
        }),
        row('b', 'one', { order: order('512m', '0.5') }),
        row('c', 'one', { order: order('2g', '1.5'), status: 'stopped', probe: null }),
      ],
    );
    expect(card).toMatchObject({ running: 2, reservedGb: 2.5, reservedCpus: 2, ais: 15 });
  });

  it('fits no world on a machine smaller than what it keeps for itself', () => {
    expect(worldsThatFit({ ...SERVER_FACTS['open-1']!, ramGb: 0.5 })).toBe(0);
  });
});

describe('serverSearch', () => {
  it('holds the server and each of its worlds, lower case', () => {
    const [card] = serverCards([machine('One')], [row('a', 'One')]);
    expect(serverSearch(card!)).toBe('one a a a.example');
  });
});
