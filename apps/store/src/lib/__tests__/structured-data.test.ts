/**
 * schema.org data for the pages (IA-4): an Organization per community and an
 * Event per encounter, written from the register. Without network the schema.org
 * validator cannot be run, so these tests pin the types and the properties
 * schema.org defines for them, and the fields Google's rich results require.
 */

import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@numinia/domain';
import { parseCommunity, parseRitual, type Community, type Ritual } from '../communities';
import { communityLd, eventLd, ldScript } from '../structured-data';

const SITE = 'https://numinia.com';

function community(extra: Record<string, unknown> = {}): Community {
  return parseCommunity('expocon', {
    name: 'Example Workshop',
    kind: { en: 'Conference', es: 'Congreso' },
    places: ['madrid', 'online'],
    summary: { en: 'People who make things.', es: 'Gente que hace cosas.' },
    links: [{ label: 'expocon.com', href: 'https://www.expocon.com/' }],
    logo: '/images/communities/expocon-logo.svg',
    ...extra,
  });
}

function ritual(extra: Record<string, unknown> = {}): Ritual {
  return parseRitual('trg26', {
    community: 'expocon',
    title: 'TRG26',
    start: '2026-10-22T16:00:00Z',
    end: '2026-10-22T18:30:00Z',
    mode: 'in-person',
    where: { en: 'Madrid', es: 'Madrid' },
    ...extra,
  });
}

const SCHEMA_ORG_PROPERTIES: Record<string, readonly string[]> = {
  Organization: ['@context', '@type', 'name', 'url', 'logo', 'description', 'location', 'sameAs'],
  Event: [
    '@context',
    '@type',
    'name',
    'url',
    'description',
    'startDate',
    'endDate',
    'eventStatus',
    'eventAttendanceMode',
    'location',
    'organizer',
    'image',
  ],
  Place: ['@type', 'name', 'address'],
  VirtualLocation: ['@type', 'url', 'name'],
};

function onlySchemaOrgProperties(node: Record<string, unknown>): void {
  const known = SCHEMA_ORG_PROPERTIES[String(node['@type'])];
  expect(known, `no property list for ${String(node['@type'])}`).toBeDefined();
  for (const key of Object.keys(node)) expect(known).toContain(key);
}

describe('communityLd', () => {
  it('is an Organization with name, url, logo and a Place per physical home', () => {
    const ld = communityLd(community(), { site: SITE, locale: 'en' });
    expect(ld).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Example Workshop',
      url: 'https://numinia.com/communities/expocon/',
      logo: 'https://numinia.com/images/communities/expocon-logo.svg',
      description: 'People who make things.',
      location: [{ '@type': 'Place', name: 'Madrid, Spain', address: 'Madrid, Spain' }],
      sameAs: ['https://www.expocon.com/'],
    });
    onlySchemaOrgProperties(ld);
  });

  it('writes the page of each language, with the language prefix and its own summary', () => {
    const es = communityLd(community(), { site: SITE, locale: 'es' });
    expect(es['url']).toBe('https://numinia.com/es/communities/expocon/');
    expect(es['description']).toBe('Gente que hace cosas.');
    for (const locale of SUPPORTED_LOCALES) {
      const ld = communityLd(community(), { site: `${SITE}/`, locale });
      const prefix = locale === 'en' ? '' : `/${locale}`;
      expect(ld['url']).toBe(`https://numinia.com${prefix}/communities/expocon/`);
      expect(ld['@type']).toBe('Organization');
    }
  });

  it('leaves out what the file does not say: no logo, no link, no physical place', () => {
    const bare = community({ logo: undefined, links: [], places: ['online', 'tba', 'home'] });
    const ld = communityLd(bare, { site: SITE, locale: 'en' });
    expect(ld).not.toHaveProperty('logo');
    expect(ld).not.toHaveProperty('sameAs');
    expect(ld).not.toHaveProperty('location');
  });
});

describe('eventLd', () => {
  it('changes only the event status on cancellation in every language', () => {
    const host = community({ name: 'Glass Quartz' });
    const timed = ritual({ title: 'Twilight' });
    const wholeDay = ritual({ title: 'Dawn', start: '2033-01-03', end: '2033-01-04' });
    for (const locale of SUPPORTED_LOCALES) {
      const options = { site: 'https://example.invalid', locale };
      for (const event of [timed, wholeDay]) {
        const scheduled = eventLd(event, host, options, false);
        expect(scheduled['eventStatus']).toBe('https://schema.org/EventScheduled');
        expect(eventLd(event, host, options, true)).toEqual({
          ...scheduled,
          eventStatus: 'https://schema.org/EventCancelled',
        });
      }
    }
  });

  it('is an Event: name, dates with their zone, attendance mode, Place and organizer', () => {
    const ld = eventLd(ritual(), community(), { site: SITE, locale: 'en' }, false);
    expect(ld).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: 'TRG26',
      url: 'https://numinia.com/rituals/trg26/',
      description: 'Madrid',
      startDate: '2026-10-22T16:00:00Z',
      endDate: '2026-10-22T18:30:00Z',
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'Place', name: 'Madrid', address: 'Madrid' },
      organizer: {
        '@type': 'Organization',
        name: 'Example Workshop',
        url: 'https://numinia.com/communities/expocon/',
      },
    });
    onlySchemaOrgProperties(ld);
  });

  it('carries the fields rich results require, with the shapes schema.org gives them', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const ld = eventLd(ritual(), community(), { site: SITE, locale }, false);
      expect(typeof ld['name']).toBe('string');
      expect(String(ld['startDate'])).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(String(ld['endDate'])).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(String(ld['eventAttendanceMode'])).toMatch(
        /^https:\/\/schema\.org\/(Offline|Online|Mixed)EventAttendanceMode$/,
      );
      expect(Date.parse(String(ld['endDate']))).toBeGreaterThanOrEqual(
        Date.parse(String(ld['startDate'])),
      );
    }
  });

  it('keeps a whole-day encounter as dates, the last day included, with no zone invented', () => {
    const ld = eventLd(
      ritual({ start: '2026-10-22', end: '2026-10-24' }),
      community(),
      { site: SITE, locale: 'es' },
      false,
    );
    expect(ld['startDate']).toBe('2026-10-22');
    expect(ld['endDate']).toBe('2026-10-24');
    expect(ld['url']).toBe('https://numinia.com/es/rituals/trg26/');
  });

  it('normalises an instant written without seconds', () => {
    const ld = eventLd(
      ritual({ start: '2026-10-22T16:00Z', end: '2026-10-22T18:30Z' }),
      community(),
      { site: SITE, locale: 'en' },
      false,
    );
    expect(ld['startDate']).toBe('2026-10-22T16:00:00Z');
    expect(ld['endDate']).toBe('2026-10-22T18:30:00Z');
  });

  it('an online encounter has a VirtualLocation at the encounter page', () => {
    const ld = eventLd(
      ritual({ mode: 'online' }),
      community(),
      { site: SITE, locale: 'en' },
      false,
    );
    expect(ld['eventAttendanceMode']).toBe('https://schema.org/OnlineEventAttendanceMode');
    expect(ld['location']).toEqual({
      '@type': 'VirtualLocation',
      url: 'https://numinia.com/rituals/trg26/',
    });
    onlySchemaOrgProperties(ld['location'] as Record<string, unknown>);
  });

  it('a mixed encounter has both a Place and a VirtualLocation', () => {
    const ld = eventLd(ritual({ mode: 'mixed' }), community(), { site: SITE, locale: 'en' }, false);
    expect(ld['eventAttendanceMode']).toBe('https://schema.org/MixedEventAttendanceMode');
    const location = ld['location'] as Record<string, unknown>[];
    expect(location.map((entry) => entry['@type'])).toEqual(['Place', 'VirtualLocation']);
    for (const entry of location) onlySchemaOrgProperties(entry);
  });

  it('with no mode written, claims no attendance mode and keeps the place', () => {
    const ld = eventLd(
      ritual({ mode: undefined }),
      community(),
      { site: SITE, locale: 'en' },
      false,
    );
    expect(ld).not.toHaveProperty('eventAttendanceMode');
    expect(ld['location']).toEqual({ '@type': 'Place', name: 'Madrid', address: 'Madrid' });
  });

  it('a held encounter keeps its past dates and is never marked as one to come', () => {
    const held = ritual({ status: 'held' });
    const ld = eventLd(held, community(), { site: SITE, locale: 'en' }, false);
    expect(Date.parse(String(ld['endDate']))).toBeLessThan(Date.parse('2026-12-19T00:00:00Z'));
    expect(ld['eventStatus']).toBe('https://schema.org/EventScheduled');
    expect(JSON.stringify(ld)).not.toMatch(/Postponed|Rescheduled|MovedOnline/);
  });

  it('adds the note and the image when the file has them', () => {
    const ld = eventLd(
      ritual({
        note: { en: 'Bring a friend.', es: 'Trae a alguien.' },
        image: { src: '/images/rituals/trg26.webp', alt: { en: 'Poster', es: 'Cartel' } },
      }),
      community(),
      { site: SITE, locale: 'es' },
      false,
    );
    expect(ld['description']).toBe('Madrid · Trae a alguien.');
    expect(ld['image']).toBe('https://numinia.com/images/rituals/trg26.webp');
  });
});

describe('ldScript', () => {
  it('writes JSON that cannot close the script element or start a comment', () => {
    const text = ldScript(
      eventLd(
        ritual({ title: 'A </script><script>x()</script> <!-- \u2028 & B' }),
        community(),
        { site: SITE, locale: 'en' },
        false,
      ),
    );
    expect(text).not.toContain('</script');
    expect(text).not.toContain('<!--');
    expect(text).not.toContain('\u2028');
    expect(text).not.toContain('&');
    const back = JSON.parse(text) as Record<string, unknown>;
    expect(back['name']).toBe('A </script><script>x()</script> <!-- \u2028 & B');
  });
});
