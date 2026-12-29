// SPDX-License-Identifier: AGPL-3.0-only
/**
 * IA-4 over the real register: every community and encounter file, in the five
 * locales, gives the required and recommended properties of its schema.org
 * type. A local shape check; it does not replace the online validator.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { SUPPORTED_LOCALES } from '@numinia/domain';
import { idFromPath, parseCommunity, parseRitual, published } from '../communities';
import { communityLd, eventLd, ldScript } from '../structured-data';

/** Every markdown file of a register folder, its front matter parsed as the pages parse it. */
function files<T>(folder: string, parse: (id: string, data: unknown) => T): T[] {
  const dir = fileURLToPath(new URL(`../../content/communities/${folder}`, import.meta.url));
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => {
      const front = readFileSync(`${dir}${name}`, 'utf8').split(/^---\s*$/m)[1] ?? '';
      return parse(idFromPath(name), parseYaml(front));
    });
}

const COMMUNITIES = published(files('', parseCommunity));
const RITUALS = files('rituals/', parseRitual).filter((ritual) =>
  COMMUNITIES.some((community) => community.id === ritual.community),
);
const communityOf = (id: string) => COMMUNITIES.find((community) => community.id === id)!;

const site = 'https://numinia.com';
const absolute = /^https?:\/\/\S+$/;
const moment = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
type Node = Record<string, unknown>;

const filled = (value: unknown): void => {
  expect(typeof value).toBe('string');
  expect(String(value).trim()).not.toBe('');
};

describe('the register as schema.org data', () => {
  it('has communities and encounters to check', () => {
    expect(COMMUNITIES.length).toBeGreaterThan(0);
    expect(RITUALS.length).toBeGreaterThan(0);
  });

  it.each(SUPPORTED_LOCALES)('every community is a complete Organization (%s)', (locale) => {
    for (const community of COMMUNITIES) {
      const node = JSON.parse(ldScript(communityLd(community, { site, locale }))) as Node;
      expect(node['@context']).toBe('https://schema.org');
      expect(node['@type']).toBe('Organization');
      filled(node['name']);
      filled(node['description']);
      expect(node['url']).toMatch(absolute);
      if (community.logo !== undefined) expect(node['logo']).toMatch(absolute);
      for (const place of (node['location'] ?? []) as Node[]) {
        filled(place['name']);
        filled(place['address']);
      }
    }
  });

  it.each(SUPPORTED_LOCALES)('every encounter is a complete Event (%s)', (locale) => {
    for (const ritual of RITUALS) {
      const community = communityOf(ritual.community);
      const node = JSON.parse(
        ldScript(eventLd(ritual, community, { site, locale }, false)),
      ) as Node;
      expect(node['@type']).toBe('Event');
      filled(node['name']);
      filled(node['description']);
      expect(node['url']).toMatch(absolute);
      expect(node['startDate']).toMatch(moment);
      expect(node['endDate']).toMatch(moment);
      expect(Date.parse(String(node['endDate']))).toBeGreaterThanOrEqual(
        Date.parse(String(node['startDate'])),
      );
      expect((node['organizer'] as Node)['url']).toMatch(absolute);
      const places = [node['location']].flat() as Node[];
      for (const place of places) {
        if (place['@type'] === 'VirtualLocation') expect(place['url']).toMatch(absolute);
        else filled(place['address']);
      }
      // Dates are the file's own: a finished encounter is never moved into the future.
      expect(String(node['startDate']).slice(0, 10)).toBe(ritual.start.slice(0, 10));
    }
  });
});
