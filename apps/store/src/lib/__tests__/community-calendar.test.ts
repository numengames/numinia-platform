/**
 * A community's own calendar: only its encounters (files and live rows), none
 * cancelled, none repeated; the grid covers them; the .ics never carries
 * another community's event, also when the community is empty.
 */

import { describe, expect, it } from 'vitest';
import type { DeskRitual } from '../accounts';
import type { Community, Ritual } from '../communities';
import {
  CALENDAR_MIN_MONTHS,
  communityCalendarHref,
  communityFeed,
  communityFeedHref,
  communityMonths,
  ownRituals,
} from '../community-calendar';

const NOW = Date.parse('2026-12-12T10:00:00.000Z');
const A = { id: 'alpha', name: 'Alpha' } as unknown as Community;
const B = { id: 'beta', name: 'Beta' } as unknown as Community;

const said = (text: string) => ({ en: text, es: text, ja: text, ko: text, 'pt-br': text });
const file = (id: string, community: string, start: string): Ritual =>
  ({
    id,
    community,
    title: said(`T ${id}`),
    start,
    end: start,
    allDay: true,
    mode: 'online',
    status: 'upcoming',
    city: false,
    where: said('Online'),
  }) as unknown as Ritual;
const row = (
  id: string,
  communityId: string,
  start: string,
  cancelledAt: string | null = null,
): DeskRitual => ({
  id,
  communityId,
  title: `Live ${id}`,
  start,
  end: start,
  allDay: true,
  mode: 'online',
  where: 'Net',
  note: null,
  worldId: null,
  createdBy: '0x1',
  createdAt: '2026-12-01T00:00:00.000Z',
  cancelledAt,
});

describe('ownRituals', () => {
  it("keeps only the community's files and live rows, by start, none cancelled or repeated", () => {
    const own = ownRituals(
      A,
      [
        file('f-a', 'alpha', '2026-12-20'),
        file('f-b', 'beta', '2026-12-15'),
        file('f-a', 'alpha', '2026-12-20'),
      ],
      [
        row('rit_00000000000000a1', 'alpha', '2026-12-18'),
        row('rit_00000000000000b1', 'beta', '2026-12-17'),
        row('rit_00000000000000a2', 'alpha', '2026-12-19', '2026-12-02T00:00:00.000Z'),
      ],
      NOW,
    );
    expect(own.map((ritual) => ritual.id)).toEqual(['rit_00000000000000a1', 'f-a']);
    expect(own.every((ritual) => ritual.community === 'alpha')).toBe(true);
  });

  it('drops a repeated id, files first', () => {
    const own = ownRituals(
      A,
      [file('same', 'alpha', '2026-12-20')],
      [row('same', 'alpha', '2026-12-21')],
      NOW,
    );
    expect(own).toHaveLength(1);
  });

  it('is empty for a community with nothing', () => {
    expect(
      ownRituals(
        A,
        [file('f-b', 'beta', '2026-12-15')],
        [row('rit_00000000000000b1', 'beta', '2026-12-17')],
        NOW,
      ),
    ).toEqual([]);
  });
});

describe('communityMonths', () => {
  it('starts at the current month, never fewer than three, and holds the encounter', () => {
    const own = ownRituals(A, [], [row('rit_00000000000000a1', 'alpha', '2027-04-05')], NOW);
    const months = communityMonths(own, new Date(NOW), 'es');
    expect(months[0]).toMatchObject({ year: 2026, month: 12 });
    expect(months.length).toBe(5);
    expect(months.at(-1)).toMatchObject({ year: 2027, month: 4, count: 1 });
  });

  it('shows the minimum months when empty', () => {
    expect(communityMonths([], new Date(NOW), 'en')).toHaveLength(CALENDAR_MIN_MONTHS);
  });
});

describe('communityFeed', () => {
  const options = { site: 'https://numinia.test', stamp: NOW };

  it('carries its own events and not the others', () => {
    const feed = communityFeed(
      A,
      [file('f-a', 'alpha', '2026-12-20'), file('f-b', 'beta', '2026-12-15')],
      options,
    );
    expect(feed).toContain('X-WR-CALNAME:Alpha · Numinia');
    expect(feed).toContain('UID:f-a@numinia.com');
    expect(feed).not.toContain('f-b');
    expect(feed).not.toContain('Beta');
  });

  it('is a valid empty calendar for an empty community', () => {
    const feed = communityFeed(B, [file('f-a', 'alpha', '2026-12-20')], options);
    expect(feed).toContain('BEGIN:VCALENDAR');
    expect(feed).toContain('END:VCALENDAR');
    expect(feed).not.toContain('BEGIN:VEVENT');
  });
});

describe('addresses', () => {
  it('speaks each locale for the page and one address for the feed', () => {
    expect(communityCalendarHref('en', 'alpha')).toBe('/communities/alpha/encuentros/');
    expect(communityCalendarHref('es', 'alpha')).toBe('/es/communities/alpha/encuentros/');
    expect(communityFeedHref('alpha')).toBe('/communities/alpha/calendar.ics');
  });
});
