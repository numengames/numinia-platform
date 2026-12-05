/**
 * A world's description file (D-124): where it lives, how it is read and
 * written, what a save may carry, and how the pages find it among the
 * archives they hold.
 */

import { describe, expect, it } from 'vitest';
import {
  DESCRIPTION_FILE,
  DESCRIPTION_PROBLEMS,
  buildWorldDescription,
  descriptionHtml,
  descriptionKey,
  descriptionLink,
  descriptionPath,
  descriptionsFrom,
  parseWorldDescription,
  pickDescription,
  readDescriptionBody,
  worldFolder,
} from '../world-description';

const FILE = `---
title: Vic Plaza
card:
  es: La plaza de Vic.
  en: Vic's square.
updated: 2026-12-05
status: draft
---

# Plaza

Un **mundo** para [Vic](https://vic.example).
`;

describe('where a description lives', () => {
  it('is one file in the folder of its world', () => {
    expect(DESCRIPTION_FILE).toBe('description.md');
    expect(worldFolder('vic-plaza')).toBe('worlds/vic-plaza');
    expect(descriptionPath('vic-plaza')).toBe('worlds/vic-plaza/description.md');
  });
});

describe('parseWorldDescription', () => {
  it('reads the front matter and the body', () => {
    expect(parseWorldDescription(FILE)).toEqual({
      title: 'Vic Plaza',
      card: { es: 'La plaza de Vic.', en: "Vic's square." },
      updated: '2026-12-05',
      body: '# Plaza\n\nUn **mundo** para [Vic](https://vic.example).',
    });
  });

  it('reads a date YAML turned into a date, and Windows line ends', () => {
    const read = parseWorldDescription(
      '---\r\nupdated: 2026-12-05T10:00:00Z\r\n---\r\nHola\r\nmundo\r\n',
    );
    expect(read.updated).toBe('2026-12-05');
    expect(read.body).toBe('Hola\nmundo');
  });

  it('is lenient: no front matter, broken YAML or odd shapes never throw', () => {
    expect(parseWorldDescription('Just text')).toEqual({
      title: '',
      card: { es: '', en: '' },
      updated: '',
      body: 'Just text',
    });
    expect(parseWorldDescription('\uFEFFJust text').body).toBe('Just text');
    expect(parseWorldDescription('---\ntitle: [unclosed\n---\nBody').body).toBe('Body');
    expect(parseWorldDescription('---\n- a\n- b\n---\nBody').title).toBe('');
    expect(parseWorldDescription('---\ncard: nope\ntitle: 7\n---\n').title).toBe('7');
    expect(parseWorldDescription('---\ncard: nope\n---\n').card).toEqual({ es: '', en: '' });
  });
});

describe('buildWorldDescription', () => {
  const write = {
    title: 'Vic Plaza',
    card: { es: 'Nueva.', en: 'New.' },
    body: 'Texto.',
    updated: '2026-12-06',
  };

  it('writes a first file', () => {
    const text = buildWorldDescription(null, write);
    expect(text).toBe(
      '---\ntitle: Vic Plaza\ncard:\n  es: Nueva.\n  en: New.\nupdated: 2026-12-06\n---\n\nTexto.\n',
    );
    expect(parseWorldDescription(text)).toEqual({ ...write, body: 'Texto.' });
  });

  it('keeps every other front matter field of the file it rewrites, and replaces the body', () => {
    const text = buildWorldDescription(FILE, write);
    expect(text).toContain('status: draft');
    expect(text).toContain('es: Nueva.');
    expect(text).not.toContain('La plaza de Vic.');
    expect(text.endsWith('Texto.\n')).toBe(true);
  });

  it('writes no body when there is none', () => {
    expect(buildWorldDescription(null, { ...write, body: '' }).endsWith('---\n')).toBe(true);
  });

  it('survives text YAML would read as something else', () => {
    const odd = { ...write, title: 'Yes: "no"', card: { es: '- a: b', en: '#c' } };
    expect(parseWorldDescription(buildWorldDescription(null, odd))).toMatchObject({
      title: 'Yes: "no"',
      card: { es: '- a: b', en: '#c' },
    });
  });
});

describe('descriptionLink and descriptionHtml', () => {
  it('lets https, mail, the site and anchors through, and nothing else', () => {
    expect(descriptionLink('https://a.example')).toEqual({
      href: 'https://a.example',
      external: true,
    });
    expect(descriptionLink('mailto:a@b.c')).toEqual({ href: 'mailto:a@b.c', external: false });
    expect(descriptionLink('/es/mundos/')).toEqual({ href: '/es/mundos/', external: false });
    expect(descriptionLink('#x')).toEqual({ href: '#x', external: false });
    expect(descriptionLink('//evil.example')).toEqual({ href: '#', external: false });
    expect(descriptionLink('ftp://x')).toEqual({ href: '#', external: false });
  });

  it('draws markdown with every character escaped and the headings one level down', () => {
    const html = descriptionHtml(
      '# Title\n\nA **bold** <script>x</script> [l](javascript:alert(1))',
    );
    expect(html).toContain('<h2');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('javascript:');
  });
});

describe('readDescriptionBody', () => {
  const ok = {
    world: 'vic-plaza',
    card: { es: ' Hola\nmundo ', en: '' },
    description: ' Texto\r\nfin \u0007',
  };

  it('reads a body and cleans it: a card is one line, a document keeps its lines', () => {
    expect(readDescriptionBody(ok)).toEqual({
      ok: true,
      value: { world: 'vic-plaza', card: { es: 'Hola mundo', en: '' }, description: 'Texto\nfin' },
    });
  });

  it('refuses what is out of shape, naming the field', () => {
    const bad = (extra: Record<string, unknown>) => readDescriptionBody({ ...ok, ...extra });
    expect(bad({ world: 'Not An Id' })).toEqual({
      ok: false,
      problems: [DESCRIPTION_PROBLEMS.world],
    });
    expect(bad({ card: { es: 'x'.repeat(141), en: '' } })).toEqual({
      ok: false,
      problems: [DESCRIPTION_PROBLEMS.card],
    });
    expect(bad({ description: 'x'.repeat(4001) })).toEqual({
      ok: false,
      problems: [DESCRIPTION_PROBLEMS.description],
    });
    expect(bad({ card: 'nope' })).toEqual({ ok: false, problems: [DESCRIPTION_PROBLEMS.card] });
    expect(bad({ extra: 1 })).toEqual({ ok: false, problems: [DESCRIPTION_PROBLEMS.card] });
    expect(readDescriptionBody(null)).toEqual({ ok: false, problems: [DESCRIPTION_PROBLEMS.card] });
  });

  it('accepts the limits exactly and refuses a save with nothing in it', () => {
    expect(
      readDescriptionBody({
        ...ok,
        card: { es: 'x'.repeat(140), en: '' },
        description: 'y'.repeat(4000),
      }).ok,
    ).toBe(true);
    expect(
      readDescriptionBody({ world: 'a', card: { es: ' ', en: '' }, description: '\n' }),
    ).toEqual({
      ok: false,
      problems: [DESCRIPTION_PROBLEMS.empty],
    });
  });
});

describe('the descriptions an install holds', () => {
  const texts = {
    '/x/.lore/archive-repo/vic/files/worlds/vic-plaza/description.md': FILE,
    '/x/.lore/archive-repo/vic/files/worlds/vic-plaza/aventura/LEEME.md': 'not one',
    '/x/.lore/archive-repo/vic/files/worlds/README.md': 'not one',
  };

  it('finds each description by its community and its world', () => {
    const found = descriptionsFrom(texts);
    expect([...found.keys()]).toEqual(['vic/vic-plaza']);
    expect(descriptionKey('vic', 'vic-plaza')).toBe('vic/vic-plaza');
    expect(found.get('vic/vic-plaza')?.title).toBe('Vic Plaza');
  });

  it('prefers the fetched archive, and the snapshot alone when forced', () => {
    const real = descriptionsFrom({
      '/x/archive-repo/vic/files/worlds/w/description.md': '---\ntitle: Real\n---\n',
    });
    const fixture = descriptionsFrom({
      '/x/archive-repo/vic/files/worlds/w/description.md': '---\ntitle: Fixture\n---\n',
      '/x/archive-repo/vic/files/worlds/z/description.md': '---\ntitle: Z\n---\n',
    });
    expect(pickDescription('vic', 'w', false, real, fixture)?.title).toBe('Real');
    expect(pickDescription('vic', 'w', true, real, fixture)?.title).toBe('Fixture');
    expect(pickDescription('vic', 'z', false, real, fixture)?.title).toBe('Z');
    expect(pickDescription('vic', 'none', false, real, fixture)).toBeNull();
  });
});
