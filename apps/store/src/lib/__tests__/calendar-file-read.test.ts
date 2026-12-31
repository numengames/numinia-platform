import { describe, expect, it } from 'vitest';
import { icsFeed, parseRitual } from '../communities';
import {
  clockIn,
  eventDays,
  readCalendarFile,
  usableZone,
  type FileDay,
} from '../calendar-file-read';

const CRLF = '\r\n';
const wrap = (...body: string[]): string =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fictional//Fixture//EN',
    ...body,
    'END:VCALENDAR',
    '',
  ].join(CRLF);
const vevent = (...lines: string[]): string =>
  [
    'BEGIN:VEVENT',
    'UID:fx@example.invalid',
    'DTSTAMP:20261201T000000Z',
    ...lines,
    'END:VEVENT',
  ].join(CRLF);
const MADRID = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Madrid',
  'BEGIN:STANDARD',
  'DTSTART:19701025T030000',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'BEGIN:DAYLIGHT',
  'DTSTART:19700329T020000',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'END:VTIMEZONE',
].join(CRLF);

const read = (
  source: string,
  zone: string | undefined,
  first = '2026-12-01',
  last = '2026-12-31',
): FileDay[] => readCalendarFile({ source, first, last, zone });
const shape = (rows: FileDay[]): string[] => rows.map((row) => `${row.day} ${row.title}`);

describe('the reader’s zone', () => {
  it('falls back to UTC for a missing, empty or unknown zone and keeps a known one', () => {
    expect(usableZone(undefined)).toBe('UTC');
    expect(usableZone('')).toBe('UTC');
    expect(usableZone('Not/AZone')).toBe('UTC');
    expect(usableZone('Asia/Tokyo')).toBe('Asia/Tokyo');
  });

  it('reads one instant as each zone’s wall clock', () => {
    const instant = Date.parse('2026-12-20T23:30:00Z');
    expect(clockIn('UTC')(instant)).toEqual({ day: '2026-12-20', time: '23:30' });
    expect(clockIn('Europe/Madrid')(instant)).toEqual({ day: '2026-12-21', time: '00:30' });
    expect(clockIn('America/New_York')(instant)).toEqual({ day: '2026-12-20', time: '18:30' });
    expect(clockIn('Asia/Tokyo')(instant)).toEqual({ day: '2026-12-21', time: '08:30' });
    expect(clockIn(undefined)(instant).time).toBe('23:30');
  });

  it('never prints hour 24 at midnight', () => {
    expect(clockIn('America/New_York')(Date.parse('2026-12-21T05:00:00Z')).time).toBe('00:00');
  });

  it('follows the clock change of March and of October', () => {
    const madrid = clockIn('Europe/Madrid');
    expect(madrid(Date.parse('2027-03-27T23:30:00Z'))).toEqual({
      day: '2027-03-28',
      time: '00:30',
    });
    expect(madrid(Date.parse('2027-03-28T23:30:00Z'))).toEqual({
      day: '2027-03-29',
      time: '01:30',
    });
    expect(madrid(Date.parse('2027-03-29T22:30:00Z')).time).toBe('00:30');
    expect(madrid(Date.parse('2026-10-24T22:30:00Z'))).toEqual({
      day: '2026-10-25',
      time: '00:30',
    });
    expect(madrid(Date.parse('2026-10-25T23:30:00Z'))).toEqual({
      day: '2026-10-26',
      time: '00:30',
    });
  });
});

describe('the days an event covers', () => {
  const utc = clockIn('UTC');
  const madrid = clockIn('Europe/Madrid');

  it('gives a whole-day event its own dates, the end being exclusive', () => {
    const start = Date.parse('2026-12-29');
    expect(eventDays(start, Date.parse('2026-12-31'), true, madrid)).toEqual({
      from: '2026-12-29',
      to: '2026-12-30',
      time: null,
    });
    expect(eventDays(start, start, true, madrid).to).toBe('2026-12-29');
  });

  it('puts a timed event on the zone’s day with the zone’s hour', () => {
    const start = Date.parse('2026-12-20T23:30:00Z');
    const end = Date.parse('2026-12-21T00:30:00Z');
    expect(eventDays(start, end, false, utc)).toEqual({
      from: '2026-12-20',
      to: '2026-12-21',
      time: '23:30',
    });
    expect(eventDays(start, end, false, madrid)).toEqual({
      from: '2026-12-21',
      to: '2026-12-21',
      time: '00:30',
    });
  });

  it('stops at midnight sharp and keeps an empty event on its start day', () => {
    const start = Date.parse('2026-12-20T22:00:00Z');
    expect(eventDays(start, Date.parse('2026-12-20T23:00:00Z'), false, utc).to).toBe('2026-12-20');
    expect(eventDays(start, Date.parse('2026-12-21T00:00:00Z'), false, utc).to).toBe('2026-12-20');
    expect(eventDays(start, start, false, utc).to).toBe('2026-12-20');
  });
});

describe('reading a file in the reader’s zone', () => {
  const after = vevent(
    'DTSTART;TZID=Europe/Madrid:20261221T003000',
    'DTEND;TZID=Europe/Madrid:20261221T013000',
    'SUMMARY:After midnight',
  );

  it('keeps a 00:30 Madrid event on its Madrid day and hour for a Madrid reader', () => {
    expect(shape(read(wrap(MADRID, after), 'Europe/Madrid'))).toEqual([
      '2026-12-21 00:30 · After midnight',
    ]);
  });

  it('moves it to the previous day for a New York reader, and forward for Tokyo', () => {
    expect(shape(read(wrap(MADRID, after), 'America/New_York'))).toEqual([
      '2026-12-20 18:30 · After midnight',
    ]);
    expect(shape(read(wrap(MADRID, after), 'Asia/Tokyo'))).toEqual([
      '2026-12-21 08:30 · After midnight',
    ]);
  });

  it('reads a UTC instant in the reader’s zone', () => {
    const utcEvent = vevent('DTSTART:20261220T233000Z', 'DTEND:20261221T003000Z', 'SUMMARY:Utc');
    expect(shape(read(wrap(utcEvent), 'Europe/Madrid'))).toEqual(['2026-12-21 00:30 · Utc']);
    expect(shape(read(wrap(utcEvent), undefined))).toEqual([
      '2026-12-20 23:30 · Utc',
      '2026-12-21 Utc',
    ]);
  });

  it('keeps a floating time at its wall clock', () => {
    const floating = vevent('DTSTART:20261221T090000', 'DTEND:20261221T100000', 'SUMMARY:Floating');
    expect(shape(read(wrap(floating), 'UTC', '2026-12-01', '2026-12-31'))).toHaveLength(1);
  });

  it('does not move a whole-day event, whatever the zone', () => {
    const whole = vevent(
      'DTSTART;VALUE=DATE:20261229',
      'DTEND;VALUE=DATE:20261231',
      'SUMMARY:Whole',
    );
    for (const zone of ['Europe/Madrid', 'America/New_York', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
      expect(shape(read(wrap(whole), zone))).toEqual(['2026-12-29 Whole', '2026-12-30 Whole']);
    }
  });

  it('gives a single-day event with no end one day, and an unnamed one a dash', () => {
    const bare = vevent('DTSTART;VALUE=DATE:20261215');
    expect(shape(read(wrap(bare), 'Asia/Tokyo'))).toEqual(['2026-12-15 —']);
  });

  it('spreads a multi-day timed event over its days, the hour on the first only', () => {
    const long = vevent('DTSTART:20261210T220000Z', 'DTEND:20261213T100000Z', 'SUMMARY:Long');
    expect(shape(read(wrap(long), 'Europe/Madrid'))).toEqual([
      '2026-12-10 23:00 · Long',
      '2026-12-11 Long',
      '2026-12-12 Long',
      '2026-12-13 Long',
    ]);
  });

  it('clips a span to the grid on both sides', () => {
    const long = vevent('DTSTART;VALUE=DATE:20261120', 'DTEND;VALUE=DATE:20270110', 'SUMMARY:Edge');
    const rows = read(wrap(long), 'UTC', '2026-12-01', '2026-12-03');
    expect(rows.map((row) => row.day)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('skips what lies outside the grid', () => {
    const early = vevent('DTSTART:20261101T100000Z', 'DTEND:20261101T110000Z', 'SUMMARY:Early');
    const late = vevent('DTSTART:20270101T100000Z', 'DTEND:20270101T110000Z', 'SUMMARY:Late');
    expect(read(wrap(early, late), 'UTC')).toEqual([]);
  });

  it('follows the October clock change inside a repeating event', () => {
    const weekly = vevent(
      'DTSTART;TZID=Europe/Madrid:20261024T233000',
      'DTEND;TZID=Europe/Madrid:20261025T003000',
      'RRULE:FREQ=DAILY;COUNT=3',
      'SUMMARY:Night',
    );
    const rows = read(wrap(MADRID, weekly), 'Europe/Madrid', '2026-10-01', '2026-10-31');
    expect(shape(rows)).toEqual([
      '2026-10-24 23:30 · Night',
      '2026-10-25 Night',
      '2026-10-25 23:30 · Night',
      '2026-10-26 Night',
      '2026-10-26 23:30 · Night',
      '2026-10-27 Night',
    ]);
  });

  it('follows the March clock change: 00:30 Madrid stays 00:30 on both sides of it', () => {
    const daily = vevent(
      'DTSTART;TZID=Europe/Madrid:20270327T003000',
      'DTEND;TZID=Europe/Madrid:20270327T013000',
      'RRULE:FREQ=DAILY;COUNT=3',
      'SUMMARY:Early',
    );
    const rows = read(wrap(MADRID, daily), 'Europe/Madrid', '2027-03-01', '2027-03-31');
    expect(shape(rows)).toEqual([
      '2027-03-27 00:30 · Early',
      '2027-03-28 00:30 · Early',
      '2027-03-29 00:30 · Early',
    ]);
    const seenFromUtc = read(wrap(MADRID, daily), 'UTC', '2027-03-01', '2027-03-31');
    expect(seenFromUtc.filter((row) => row.title.includes(':')).map((row) => row.title)).toEqual([
      '23:30 · Early',
      '23:30 · Early',
      '22:30 · Early',
    ]);
  });

  it('skips cancelled events, cancelled occurrences and recurrence exceptions', () => {
    const cancelled = vevent('DTSTART;VALUE=DATE:20261228', 'STATUS:CANCELLED', 'SUMMARY:No');
    const series = [
      'BEGIN:VEVENT',
      'UID:series@example.invalid',
      'DTSTART:20261201T100000Z',
      'DTEND:20261201T110000Z',
      'RRULE:FREQ=DAILY;COUNT=3',
      'SUMMARY:Series',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:series@example.invalid',
      'RECURRENCE-ID:20261202T100000Z',
      'DTSTART:20261202T120000Z',
      'DTEND:20261202T130000Z',
      'STATUS:CANCELLED',
      'SUMMARY:Series',
      'END:VEVENT',
    ].join(CRLF);
    expect(shape(read(wrap(cancelled, series), 'UTC'))).toEqual([
      '2026-12-01 10:00 · Series',
      '2026-12-03 10:00 · Series',
    ]);
  });

  it('cuts a title at 512 characters', () => {
    const rows = read(
      wrap(vevent('DTSTART;VALUE=DATE:20261215', `SUMMARY:${'x'.repeat(900)}`)),
      'UTC',
    );
    expect(rows[0]?.title).toHaveLength(512);
  });
});

describe('what is refused', () => {
  it('rejects text that is not a calendar', () => {
    expect(() => read('just some text', 'UTC')).toThrow();
  });

  it('rejects a document whose root is not a calendar', () => {
    expect(() => read(['BEGIN:VEVENT', 'END:VEVENT', ''].join(CRLF), 'UTC')).toThrow('calendar');
  });

  it('rejects more than 3000 events', () => {
    const many = Array.from({ length: 3001 }, () => vevent('DTSTART;VALUE=DATE:20261215')).join(
      CRLF,
    );
    expect(() => read(wrap(many), 'UTC')).toThrow('events');
  });

  it('stops an endless rule at the occurrence budget', () => {
    const endless = vevent(
      'DTSTART:19000101T100000Z',
      'DTEND:19000101T110000Z',
      'RRULE:FREQ=DAILY',
    );
    expect(() => read(wrap(endless), 'UTC')).toThrow('limit');
    // Walks the whole budget; slow on a loaded machine.
  }, 30_000);

  it('stops an endless rule at 5000 chips', () => {
    const endless = vevent(
      'DTSTART:20261201T100000Z',
      'DTEND:20261201T110000Z',
      'RRULE:FREQ=DAILY',
    );
    expect(() => read(wrap(endless), 'UTC', '2026-12-01', '2200-01-01')).toThrow('limit');
  });

  it('stops an endless rule at the end of the grid without error', () => {
    const endless = vevent(
      'DTSTART:20261201T100000Z',
      'DTEND:20261201T110000Z',
      'RRULE:FREQ=DAILY',
    );
    expect(read(wrap(endless), 'UTC', '2026-12-01', '2026-12-10')).toHaveLength(10);
  });

  it('stops at 5000 chips', () => {
    const wide = [1, 2]
      .map(() => vevent('DTSTART;VALUE=DATE:20100101', 'DTEND;VALUE=DATE:20300101'))
      .join(CRLF);
    expect(() => read(wrap(wide), 'UTC', '2010-01-01', '2030-01-01')).toThrow('limit');
  });

  it('forgets the zones of one file before the next', () => {
    const own = [
      'BEGIN:VTIMEZONE',
      'TZID:Custom/Zone',
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0300',
      'TZOFFSETTO:+0300',
      'END:STANDARD',
      'END:VTIMEZONE',
    ].join(CRLF);
    const event = vevent(
      'DTSTART;TZID=Custom/Zone:20261215T010000',
      'DTEND;TZID=Custom/Zone:20261215T020000',
    );
    expect(shape(read(wrap(own, event), 'UTC'))[0]).toBe('2026-12-14 22:00 · —');
    expect(() => read('garbage', 'UTC')).toThrow();
    expect(shape(read(wrap(event), 'UTC'))).toHaveLength(1);
  });
});

describe('a timed ritual of the register, out and back', () => {
  const ritual = parseRitual('fx-timed', {
    community: 'fx',
    title: 'Fixture timed',
    start: '2026-12-21T23:30:00Z',
    end: '2026-12-22T00:30:00Z',
    where: { en: 'Online', es: 'En línea' },
  });
  const feed = icsFeed([ritual], [], {
    name: 'Fixture',
    site: 'https://example.invalid',
    locale: 'en',
    stamp: Date.parse('2026-12-01T00:00:00Z'),
  });

  it('is written with UTC instants ending in Z, and no zone parameter', () => {
    expect(feed).toContain('DTSTART:20261221T233000Z\r\n');
    expect(feed).toContain('DTEND:20261222T003000Z\r\n');
    expect(feed).not.toMatch(/DTSTART;/);
  });

  it('comes back as the same instant for a reader in any zone', () => {
    expect(shape(read(feed, 'Europe/Madrid'))).toEqual(['2026-12-22 00:30 · Fixture timed · fx']);
    expect(shape(read(feed, 'America/New_York'))).toEqual([
      '2026-12-21 18:30 · Fixture timed · fx',
    ]);
    expect(shape(read(feed, 'Asia/Tokyo'))).toEqual(['2026-12-22 08:30 · Fixture timed · fx']);
    expect(shape(read(feed, 'UTC'))).toEqual([
      '2026-12-21 23:30 · Fixture timed · fx',
      '2026-12-22 Fixture timed · fx',
    ]);
  });
});
