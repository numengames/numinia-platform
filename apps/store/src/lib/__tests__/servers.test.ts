import { describe, expect, it } from 'vitest';
import { serverCards, serverSearch } from '../servers';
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

describe('serverSearch', () => {
  it('holds the server and each of its worlds, lower case', () => {
    const [card] = serverCards([machine('One')], [row('a', 'One')]);
    expect(serverSearch(card!)).toBe('one a a a.example');
  });
});
