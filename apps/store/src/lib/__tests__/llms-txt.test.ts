/**
 * `/llms.txt` (IA-2): what an AI reads to know Numinia. The tests count the
 * entries against the register, keep the communities of the house out, and pin
 * how an AI connects to the relay.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { SUPPORTED_LOCALES } from '@numinia/domain';
import {
  idFromPath,
  parseCommunity,
  parseRitual,
  published,
  type Community,
  type Ritual,
} from '../communities';
import { llmsTxt } from '../llms-txt';
import { RELAY_URL } from '../panel-agentes';

const SITE = 'https://numinia.com';
const COMMONS = { href: 'https://example.invalid/commons', name: 'Agora Plaza' };

function community(id: string, extra: Record<string, unknown> = {}): Community {
  return parseCommunity(id, {
    name: `Community ${id}`,
    kind: { en: 'Conference', es: 'Congreso' },
    places: ['madrid'],
    summary: { en: `Summary of ${id}.`, es: `Resumen de ${id}.` },
    ...extra,
  });
}

function ritual(id: string, communityId: string, extra: Record<string, unknown> = {}): Ritual {
  return parseRitual(id, {
    community: communityId,
    title: { en: `Meeting ${id}`, es: `Encuentro ${id}` },
    start: '2026-10-22T16:00:00Z',
    end: '2026-10-22T18:00:00Z',
    mode: 'online',
    where: { en: 'Online', es: 'En línea' },
    ...extra,
  });
}

const OPEN = community('open', {
  sede: { href: 'https://open.example/', world: 'open-world' },
});
const OTHER = community('other', {
  worlds: [{ href: 'https://other.example/', world: 'annex', name: { en: 'Annex', es: 'Anexo' } }],
});
const HIDDEN = community('hidden', { visibility: 'house' });

describe('llmsTxt', () => {
  const text = llmsTxt({
    site: `${SITE}/`,
    communities: [OPEN, OTHER, HIDDEN],
    rituals: [ritual('r-open', 'open'), ritual('r-other', 'other'), ritual('r-hidden', 'hidden')],
    commons: COMMONS,
  });

  it('opens with the name and a plain sentence on what Numinia is, in English', () => {
    expect(text.startsWith('# Numinia\n\n> ')).toBe(true);
    expect(text.endsWith('\n')).toBe(true);
  });

  it('lists each published community once, with its page in the five languages', () => {
    for (const community of [OPEN, OTHER]) {
      expect(text).toContain(`https://numinia.com/communities/${community.id}/`);
      for (const locale of SUPPORTED_LOCALES.filter((entry) => entry !== 'en')) {
        expect(text).toContain(`https://numinia.com/${locale}/communities/${community.id}/`);
      }
    }
    expect(
      text.match(/^- \[Community [^\]]*\]\(https:\/\/numinia\.com\/communities\//gm),
    ).toHaveLength(2);
  });

  it('keeps out a community of the house and the encounters it holds', () => {
    expect(text).not.toContain('hidden');
    expect(text).not.toContain('Hidden');
    expect(text).not.toContain('r-hidden');
  });

  it('lists the encounters of the published communities, each once, in the five languages', () => {
    expect(text).toContain('https://numinia.com/rituals/r-open/');
    expect(text).toContain('https://numinia.com/ko/rituals/r-other/');
    expect(text.match(/^- \[Meeting /gm)).toHaveLength(2);
  });

  it('lists the commons and the worlds the communities say they have', () => {
    expect(text).toContain(`[Agora Plaza](${COMMONS.href})`);
    expect(text).toContain('https://open.example/');
    expect(text).toContain('[Annex](https://other.example/)');
  });

  it('tells how to connect an AI: the relay address, OAuth, the tools and who switches it on', () => {
    expect(text).toContain(RELAY_URL);
    expect(text).toContain('OAuth');
    for (const tool of [
      'quien_soy',
      'mundos',
      'entrar',
      'salir',
      'mirar',
      'decir',
      'ir_a',
      'colocar',
    ]) {
      expect(text).toContain(tool);
    }
    expect(text).toContain('Panel › Agents');
  });

  it('says only what the relay does: no claim the code does not carry', () => {
    expect(text).not.toMatch(/llms-full|openapi/i);
  });

  it('with nothing to list, says so rather than leaving a bare heading', () => {
    const empty = llmsTxt({ site: SITE, communities: [HIDDEN], rituals: [], commons: COMMONS });
    expect(empty).toContain('No community is published yet.');
    expect(empty).toContain('No encounter is published yet.');
    expect(empty).not.toContain('hidden');
  });

  it('leaves out a world that only this machine can reach', () => {
    const local = community('local', {
      sede: { href: 'https://lab.numinia.localhost/', world: 'lab' },
      worlds: [
        { href: 'https://localhost:8080/', world: 'a' },
        { href: 'https://127.0.0.1:8080/x', world: 'b' },
        { href: 'https://real.example/', world: 'real' },
        { href: 'https://[::1]/', world: 'c' },
      ],
    });
    const out = llmsTxt({ site: SITE, communities: [local], rituals: [], commons: COMMONS });
    expect(out).not.toMatch(/localhost|127\.0\.0\.1/);
    expect(out).toContain('https://real.example/');
  });

  it('names a home by its own name, and says an encounter past was held', () => {
    const named = community('named', {
      sede: {
        href: 'https://hall.example/',
        world: 'hall',
        name: { en: 'Great hall', es: 'Gran sala' },
      },
    });
    const past = ritual('r-past', 'named', {
      status: 'held',
      start: '2020-01-10T16:00:00Z',
      end: '2020-01-10T18:00:00Z',
    });
    const out = llmsTxt({
      site: SITE,
      communities: [named],
      rituals: [past],
      commons: COMMONS,
    });
    expect(out).toContain('[Great hall](https://hall.example/): world of Community named.');
    expect(out).toContain('2020-01-10, held, by Community named.');
  });

  it('a world a community lists twice appears once', () => {
    const twice = community('twice', {
      sede: { href: 'https://twice.example/' },
      worlds: [{ href: 'https://twice.example/', world: 'twice' }],
    });
    const out = llmsTxt({ site: SITE, communities: [twice], rituals: [], commons: COMMONS });
    expect(out.match(/https:\/\/twice\.example\//g)).toHaveLength(1);
  });
});

describe('llmsTxt against the register on disk', () => {
  const content = fileURLToPath(new URL('../../content/communities/', import.meta.url));
  const files = (dir: string): string[] =>
    readdirSync(dir)
      .filter((file) => file.endsWith('.md'))
      .map((file) => `${dir}${file}`);
  const read = (file: string): unknown =>
    parseYaml(/^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'))![1]!);
  const register = files(content).map((file) => parseCommunity(idFromPath(file), read(file)));
  const all = files(`${content}rituals/`).map((file) => parseRitual(idFromPath(file), read(file)));
  const visible = published(register);
  const ids = new Set(visible.map((entry) => entry.id));
  const rituals = all.filter((entry) => ids.has(entry.community));
  const text = llmsTxt({ site: SITE, communities: register, rituals: all, commons: COMMONS });

  it('counts as many communities and encounters as the register publishes', () => {
    expect(visible.length).toBeGreaterThan(0);
    expect(rituals.length).toBeGreaterThan(0);
    expect(text.match(/^- \[.*\]\(https:\/\/numinia\.com\/communities\//gm)).toHaveLength(
      visible.length,
    );
    expect(text.match(/^- \[.*\]\(https:\/\/numinia\.com\/rituals\//gm)).toHaveLength(
      rituals.length,
    );
  });

  it('lists no world on a name only this machine knows', () => {
    expect(text).not.toMatch(/\.localhost|127\.0\.0\.1/);
  });

  it('names no community with `visibility: house` and links none of its pages', () => {
    const hidden = register.filter((entry) => entry.visibility === 'house');
    expect(hidden.length).toBeGreaterThan(0);
    for (const entry of hidden) {
      expect(text).not.toContain(`/communities/${entry.id}/`);
      expect(text).not.toContain(`[${entry.name}]`);
    }
    for (const entry of all.filter((one) => !ids.has(one.community))) {
      expect(text).not.toContain(`/rituals/${entry.id}/`);
    }
  });
});
