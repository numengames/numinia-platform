/**
 * A community's own calendar (2026-12-12): ITS encounters and nobody else's,
 * for its page's calendar and its .ics feed. The register's files and the
 * till's rows (the ones published live from the site) are narrowed to the
 * one community twice — by the query and here — so a feed or a grid can never
 * carry another community's encounter, empty ones and born ones included.
 * Only public things travel: a cancelled row never does, and a community
 * that is not published never reaches this module (the loaders answer 404).
 */

import type { DeskRitual } from './accounts';
import { localeHref } from './app-nav';
import {
  calendarMonths,
  firstMonth,
  icsFeed,
  monthsToCover,
  ritualsOf,
  type CalendarMonth,
  type Community,
  type Ritual,
} from './communities';
import { allRituals } from './rituals-till';
import type { SupportedLocale } from '@numinia/domain';

/** The months the grid shows at least, from the first one that has something. */
export const CALENDAR_MIN_MONTHS = 3;

/**
 * Every public encounter of one community, by start: its files plus its live
 * rows, with the other communities' dropped and a repeated id kept once.
 */
export function ownRituals(
  community: Community,
  files: readonly Ritual[],
  rows: readonly DeskRitual[],
  nowMs: number,
): readonly Ritual[] {
  const mine = rows.filter((row) => row.communityId === community.id && row.cancelledAt === null);
  return allRituals(ritualsOf(community.id, files), mine, [community], nowMs);
}

/** The month grid of those encounters: from the current month (or earlier, if one is coming), at least three months. */
export function communityMonths(
  rituals: readonly Ritual[],
  now: Date,
  locale: SupportedLocale,
): readonly CalendarMonth[] {
  const floor = { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
  const from = firstMonth(rituals, floor);
  return calendarMonths(from, monthsToCover(from, rituals, CALENDAR_MIN_MONTHS), rituals, locale);
}

/** The community's .ics: only its own encounters, named by it; an empty community gets an empty, valid calendar. */
export function communityFeed(
  community: Community,
  rituals: readonly Ritual[],
  options: { readonly site: string; readonly stamp: number },
): string {
  return icsFeed(ritualsOf(community.id, rituals), [community], {
    name: `${community.name} · Numinia`,
    site: options.site,
    locale: 'en',
    stamp: options.stamp,
  });
}

/** The community's calendar page. */
export function communityCalendarHref(locale: SupportedLocale, id: string): string {
  return localeHref(locale, `/communities/${id}/encuentros/`);
}

/** Its subscription address: the same in every language. */
export function communityFeedHref(id: string): string {
  return `/communities/${id}/calendar.ics`;
}
