import { describe, expect, it } from 'vitest';
import { diskLow, providerOf, serverCards, serverScale, serverSearch, share } from '../servers';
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

const order = (memory: string, cpus: string) => ({ limits: { memory, cpus } }) as WorldRow['order'];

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

  it('carries the disk its door measures and how many of its worlds run', () => {
    const cards = serverCards(
      [machine('one', { disk: { freeBytes: 5, totalBytes: 40 } }), machine('two')],
      [row('a', 'one'), row('b', 'one', { status: 'stopped' }), row('c', 'old')],
    );
    expect(cards[0]).toMatchObject({ running: 1, disk: { freeBytes: 5, totalBytes: 40 } });
    expect(cards[1]).toMatchObject({ running: 0, disk: null });
    expect(cards[2]).toMatchObject({ running: 1, disk: null });
  });

  it('adds up what its running worlds reserve by their orders, and the AIs inside', () => {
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

  it('says who rents out a machine of the fleet by its host, and nothing for one it cannot place', () => {
    const cards = serverCards(
      [machine('open-1'), machine('bronte-xs-ca-003'), machine('elsewhere')],
      [row('b', 'old')],
    );
    expect(cards.map((card) => card.provider)).toEqual(['OVH', 'OVH', null, null]);
  });
});

describe('providerOf', () => {
  it('reads the provider from the end of the host name', () => {
    expect(providerOf('vps-1.vps.ovh.net')).toBe('OVH');
    expect(providerOf('vps-1.vps.ovh.ca')).toBe('OVH');
    expect(providerOf('box.example.com')).toBeNull();
    expect(providerOf(null)).toBeNull();
  });
});

describe('what the charts compare', () => {
  it('scales a server against the biggest one, and draws no bar against nothing', () => {
    const cards = serverCards(
      [machine('one'), machine('two')],
      [
        row('a', 'one', {
          order: order('2g', '1.5'),
          probe: { ok: true, users: 4, ais: 1, uptime: 1, commit: null },
        }),
        row('b', 'two', {
          order: order('1g', '1'),
          probe: { ok: true, users: 1, ais: 3, uptime: 1, commit: null },
        }),
      ],
    );
    expect(serverScale(cards)).toEqual({ people: 4, ais: 3, reservedGb: 2, reservedCpus: 1.5 });
    expect(serverScale([])).toEqual({ people: 0, ais: 0, reservedGb: 0, reservedCpus: 0 });
    expect(share(1, 4)).toBe(0.25);
    expect(share(9, 4)).toBe(1);
    expect(share(-1, 4)).toBe(0);
    expect(share(3, 0)).toBeNull();
  });

  it('warns of a disk with less than 15 % free', () => {
    expect(diskLow({ freeBytes: 14, totalBytes: 100 })).toBe(true);
    expect(diskLow({ freeBytes: 15, totalBytes: 100 })).toBe(false);
  });
});

describe('serverSearch', () => {
  it('holds the server and each of its worlds, lower case', () => {
    const [card] = serverCards([machine('One')], [row('a', 'One')]);
    expect(serverSearch(card!)).toBe('one a a a.example');
  });
});
