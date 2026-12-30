/**
 * Every community's anniversary comes back every year (D-142): a year after
 * the day it joined, then each year on that day. Its own page, calendar and
 * panel show it; the city's only when the community publishes it there.
 */
import { describe, expect, it } from 'vitest';
import {
  anniversaryOf,
  held,
  icsFeed,
  joinedToday,
  parseCommunity,
  parseRitual,
  settle,
  upcoming,
  withAnniversaries,
  type Community,
  type Ritual,
} from '../communities';

const CARD = {
  name: 'Fixture Guild',
  kind: { en: 'Guild', es: 'Gremio' },
  places: ['online'],
  summary: { en: 'A fixture.', es: 'Un ejemplo.' },
  links: [],
  joined: '2026-10-14',
};

const guild = (extra: Record<string, unknown> = {}, id = 'fixture-guild'): Community =>
  parseCommunity(id, { ...CARD, ...extra });

const FEED = { name: 'Fixture', site: 'https://example.test', locale: 'en', stamp: 0 };

const MEETUP: Ritual = parseRitual('fixture-meetup-2027', {
  community: 'fixture-guild',
  title: 'Fixture Meetup',
  start: '2027-03-01',
  end: '2027-03-01',
  where: { en: 'The commons', es: 'El común' },
});

function shape(list: readonly Ritual[]) {
  return list.map(({ id, status, start }) => `${id} ${status} ${start}`);
}

describe('the day a community joined', () => {
  it('reads `joined`, quoted or as the date YAML makes of it', () => {
    expect(guild().joined).toBe('2026-10-14');
    expect(guild({ joined: new Date('2026-10-14T00:00:00Z') }).joined).toBe('2026-10-14');
  });

  it('negative: refuses a day that is not one, naming the file', () => {
    expect(() => guild({ joined: '2026-13-40' })).toThrow('communities/fixture-guild.md.joined');
    expect(() => guild({ joined: 20261014 })).toThrow('communities/fixture-guild.md.joined');
  });

  it('negative: refuses 29 February, which most years lack', () => {
    expect(() => guild({ joined: '2028-02-29' })).toThrow(
      'communities/fixture-guild.md: a community cannot join on 29 February',
    );
  });

  it('may be left out: such a community has no anniversary yet', () => {
    const { joined: _joined, ...rest } = CARD;
    expect(parseCommunity('fixture-bare', rest).joined).toBeUndefined();
  });

  it('a community created today joins today, and on 1 March instead of 29 February', () => {
    expect(joinedToday(new Date('2026-12-21T23:59:00Z'))).toBe('2026-12-21');
    expect(joinedToday(new Date('2028-02-29T10:00:00Z'))).toBe('2028-03-01');
  });
});

describe('where the anniversary shows', () => {
  it('reads `anniversary: city | own`, and leaves it out when absent', () => {
    expect(guild({ anniversary: 'city' }).anniversary).toBe('city');
    expect(guild({ anniversary: 'own' }).anniversary).toBe('own');
    expect('anniversary' in guild()).toBe(false);
  });

  it('negative: refuses any other place, naming the file', () => {
    expect(() => guild({ anniversary: 'public' })).toThrow('communities/fixture-guild.md');
  });
});

describe('the editions', () => {
  it('the first is a year after joining, never the day itself', () => {
    const seed = anniversaryOf(guild());
    expect(seed).toMatchObject({
      id: 'fixture-guild-anniversary-2027',
      community: 'fixture-guild',
      start: '2027-10-14',
      end: '2027-10-14',
      allDay: true,
      city: false,
      every: 'year',
      status: 'upcoming',
    });
    expect(seed?.title).toMatchObject({
      en: "Fixture Guild's anniversary on Numinia",
      es: 'Aniversario de Fixture Guild en Numinia',
    });
  });

  it('negative: none for a community that does not say when it joined', () => {
    const { joined: _joined, ...rest } = CARD;
    expect(anniversaryOf(parseCommunity('fixture-bare', rest))).toBeUndefined();
  });

  it('at 21 December 2026: the 2027 edition ahead, nothing held yet', () => {
    const settled = settle(
      withAnniversaries([], [guild()], 'own'),
      new Date('2026-12-21T09:00:00Z'),
    );
    expect(shape(settled)).toEqual(['fixture-guild-anniversary-2027 upcoming 2027-10-14']);
    expect(held(settled)).toEqual([]);
  });

  it('on the day itself the edition is still the next one', () => {
    const settled = settle(
      withAnniversaries([], [guild()], 'own'),
      new Date('2027-10-14T12:00:00Z'),
    );
    expect(shape(upcoming(settled))).toEqual([
      'fixture-guild-anniversary-2027 upcoming 2027-10-14',
    ]);
  });

  it('at 15 October 2028: 2027 and 2028 held, 2029 ahead', () => {
    const settled = settle(
      withAnniversaries([], [guild()], 'own'),
      new Date('2028-10-15T00:00:00Z'),
    );
    expect(shape(settled)).toEqual([
      'fixture-guild-anniversary-2027 held 2027-10-14',
      'fixture-guild-anniversary-2028 held 2028-10-14',
      'fixture-guild-anniversary-2029 upcoming 2029-10-14',
    ]);
  });

  it('negative: an edition the house filed with that id stands, never a twin', () => {
    const filed = parseRitual('fixture-guild-anniversary-2027', {
      community: 'fixture-guild',
      title: 'Fixture Guild turns one',
      start: '2027-10-16',
      end: '2027-10-16',
      where: { en: 'The commons', es: 'El común' },
    });
    const list = withAnniversaries([filed], [guild()], 'own');
    expect(list).toEqual([filed]);
  });
});

describe('the city and the community', () => {
  const own = guild();
  const shared = guild({ anniversary: 'city', name: 'Shared Guild' }, 'shared-guild');
  const now = new Date('2026-12-21T09:00:00Z');

  it('negative: an `own` anniversary is not on the city', () => {
    const city = settle(withAnniversaries([MEETUP], [own], 'city'), now);
    expect(shape(city)).toEqual(['fixture-meetup-2027 upcoming 2027-03-01']);
    const feed = icsFeed(city, [own], FEED);
    expect(feed).not.toContain('anniversary');
  });

  it('a `city` anniversary is on the city', () => {
    const city = settle(withAnniversaries([MEETUP], [own, shared], 'city'), now);
    expect(shape(city)).toEqual([
      'fixture-meetup-2027 upcoming 2027-03-01',
      'shared-guild-anniversary-2027 upcoming 2027-10-14',
    ]);
  });

  it("the community's own calendar carries its anniversary", () => {
    const mine = settle(withAnniversaries([MEETUP], [own], 'own'), now);
    expect(shape(mine)).toEqual([
      'fixture-meetup-2027 upcoming 2027-03-01',
      'fixture-guild-anniversary-2027 upcoming 2027-10-14',
    ]);
    const feed = icsFeed(mine, [own], FEED);
    expect(feed).toContain('UID:fixture-guild-anniversary-2027@numinia.com');
    expect(feed).toContain('DTSTART;VALUE=DATE:20271014');
    expect(feed).toContain('URL:https://example.test/rituals/fixture-guild-anniversary-2027/');
  });
});
