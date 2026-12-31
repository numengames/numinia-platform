import { describe, expect, it } from 'vitest';
import { SERVER_SORTS, serverCards, serverSearch, sortServers, worldsThatFit } from '../servers';
import { SERVER_FACTS } from '../machines-private';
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

  it('knows who rents out each of the house servers, and guesses no renewal day', () => {
    const [card] = serverCards([machine('open-1')], [], SERVER_FACTS);
    expect(card?.facts).toEqual(SERVER_FACTS['open-1']);
    expect(card?.facts.provider).toBe('OVH');
    expect(card?.facts.eurMonth).toBe(3.81);
    expect(Object.values(SERVER_FACTS).every((own) => own.renewsOn === null)).toBe(true);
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

describe('sortServers', () => {
  const facts = {
    b: {
      provider: 'OVH',
      country: 'FR',
      model: 'VPS-2',
      vcores: 4,
      ramGb: 8,
      eurMonth: 7.21,
      renewsOn: null,
    },
    a: {
      provider: 'Acme',
      country: null,
      model: 'VPS-1',
      vcores: 2,
      ramGb: 4,
      eurMonth: 3.81,
      renewsOn: null,
    },
  };
  const cards = serverCards(
    [
      machine('b', { disk: { freeBytes: 30, totalBytes: 40 } }),
      machine('a', { open: false, reason: 'timeout', disk: { freeBytes: 5, totalBytes: 40 } }),
    ],
    [row('w1', 'b'), row('w2', 'b'), row('w3', 'a', { probe: null }), row('w4', 'old')],
    facts,
  );
  const order = (key: (typeof SERVER_SORTS)[number], down = false) =>
    sortServers(cards, key, down).map((card) => card.id);

  it('puts them in order by each column, upwards and downwards', () => {
    expect(order('id')).toEqual(['a', 'b', 'old']);
    expect(order('id', true)).toEqual(['old', 'b', 'a']);
    expect(order('state')).toEqual(['b', 'old', 'a']);
    expect(order('running', true)).toEqual(['b', 'a', 'old']);
    expect(order('people')).toEqual(['a', 'old', 'b']);
    expect(SERVER_SORTS).toHaveLength(8);
  });

  it('leaves the ones that do not say last, either way', () => {
    expect(order('disk')).toEqual(['a', 'b', 'old']);
    expect(order('disk', true)).toEqual(['b', 'a', 'old']);
    expect(order('provider')).toEqual(['a', 'b', 'old']);
    expect(order('model', true)).toEqual(['b', 'a', 'old']);
    expect(order('cost')).toEqual(['a', 'b', 'old']);
    expect(sortServers([...cards].reverse(), 'cost').map((card) => card.id)).toEqual([
      'a',
      'b',
      'old',
    ]);
  });

  it('keeps the order of their names on a tie, and of two that do not say', () => {
    const twins = serverCards([machine('z'), machine('y')], []);
    expect(sortServers(twins, 'running').map((card) => card.id)).toEqual(['y', 'z']);
    expect(sortServers(twins, 'cost', true).map((card) => card.id)).toEqual(['y', 'z']);
  });
});
