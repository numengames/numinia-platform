/**
 * «Tu agenda», the voluntary community overlay: the address is
 * the only state, only published ids pass, nothing is an RSVP, nothing repeats.
 */

import { describe, expect, it } from 'vitest';
import {
  OVERLAY_PARAM,
  overlaid,
  overlayHref,
  overlayRituals,
  readOverlay,
  upcomingCounts,
} from '../agenda-overlay';
import { parseRitual, type Ritual } from '../communities';

const NOW = new Date('2026-10-17T12:00:00.000Z');
const PUBLIC = ['trgcon', 'tessera', 'lemuria'] as const;

const make = (id: string, community: string, extra: Record<string, unknown>): Ritual =>
  parseRitual(id, { community, title: id, where: { en: 'Madrid', es: 'Madrid' }, ...extra });

const a = make('a', 'trgcon', { start: '2026-11-05', end: '2026-11-05' });
const b = make('b', 'tessera', { start: '2026-10-20', end: '2026-10-20' });
const c = make('c', 'lemuria', { start: '2026-12-01', end: '2026-12-01' });
const secret = make('s', 'private-house', { start: '2026-10-21', end: '2026-10-21' });
const old = make('old', 'tessera', { start: '2026-09-01', end: '2026-09-01' });
const held = make('held', 'tessera', { start: '2027-01-01', end: '2027-01-01', status: 'held' });
const all = [a, b, c, secret, old, held];

describe('readOverlay', () => {
  const read = (...values: string[]): readonly string[] => readOverlay(values, PUBLIC);

  it('chooses nothing by default', () => {
    expect(read()).toEqual([]);
    expect(OVERLAY_PARAM).toBe('communities');
  });
  it('reads comma-separated and repeated values, once each, in register order', () => {
    expect(read('lemuria,trgcon', 'trgcon')).toEqual(['trgcon', 'lemuria']);
    expect(read(' tessera ')).toEqual(['tessera']);
  });
  it('drops ids that are not published communities', () => {
    expect(read('private-house,../x,constructor,tessera')).toEqual(['tessera']);
    expect(read('')).toEqual([]);
  });
  it('bounds how much one request is read', () => {
    const noise = Array.from({ length: 300 }, (_, i) => `n${i}`).join(',');
    expect(read(`${noise},tessera`)).toEqual([]);
  });
  it('tolerates a register that lists an id twice', () => {
    expect(readOverlay(['a'], ['a', 'a'])).toEqual(['a']);
  });
});

describe('overlayHref', () => {
  it('writes the choice in the address, and the plain address for none', () => {
    expect(overlayHref('/es/agenda/', [])).toBe('/es/agenda/');
    const href = overlayHref('/agenda/', ['trgcon', 'lemuria']);
    expect(href).toBe('/agenda/?communities=trgcon&communities=lemuria');
    const back = new URL(href, 'https://numinia.invalid').searchParams.getAll(OVERLAY_PARAM);
    expect(readOverlay(back, PUBLIC)).toEqual(['trgcon', 'lemuria']);
  });
  it('encodes what it is given', () => {
    expect(overlayHref('/agenda/', ['a&b=c'])).toBe('/agenda/?communities=a%26b%3Dc');
  });
});

describe('overlayRituals', () => {
  it('lays only the upcoming encounters of the chosen, published communities, soonest first', () => {
    const over = overlayRituals(['trgcon', 'tessera'], [...PUBLIC], all, [], NOW);
    expect(over.map((r) => r.id)).toEqual(['b', 'a']);
  });
  it('shows nothing when nothing is chosen', () => {
    expect(overlayRituals([], [...PUBLIC], all, [], NOW)).toEqual([]);
  });
  it('never lays a community that is not published, even if asked', () => {
    expect(overlayRituals(['private-house'], [...PUBLIC], all, [], NOW)).toEqual([]);
  });
  it('does not repeat what the person already confirmed, nor an id twice', () => {
    const over = overlayRituals(['trgcon', 'tessera'], [...PUBLIC], [...all, b], ['a'], NOW);
    expect(over.map((r) => r.id)).toEqual(['b']);
  });
  it('does not mutate its input', () => {
    const copy = [...all];
    overlayRituals(['trgcon'], [...PUBLIC], all, [], NOW);
    expect(all).toEqual(copy);
  });
});

describe('overlaid', () => {
  it('joins the confirmed and the laid ones by start with no id twice', () => {
    expect(overlaid([a], [b, a]).map((r) => r.id)).toEqual(['b', 'a']);
    expect(overlaid([], [])).toEqual([]);
  });
});

describe('upcomingCounts', () => {
  it('counts the coming public encounters per published community', () => {
    expect(upcomingCounts([...PUBLIC], [...all, b], NOW)).toEqual({
      trgcon: 1,
      tessera: 1,
      lemuria: 1,
    });
  });
  it('ignores communities that are not in the list, even prototype names', () => {
    const odd = make('odd', 'constructor', { start: '2026-10-22', end: '2026-10-22' });
    expect(upcomingCounts(['trgcon'], [odd, secret], NOW)).toEqual({ trgcon: 0 });
  });
});
