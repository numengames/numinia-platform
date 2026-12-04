import { describe, expect, it } from 'vitest';
import type { FaceView } from '../community-face';
import {
  FACE_FIELDS,
  FACE_LANGS,
  LINK_START,
  changed,
  cleanedLinks,
  draftOf,
  oneLine,
  problemWords,
  problemsOf,
  saveOf,
  shownLogo,
} from '../community-face-fields';
import { COMMUNITY_LIMITS } from '../community-limits';

const face: FaceView = {
  communityId: 'demo',
  name: 'Demo',
  places: ['madrid'],
  does: { es: 'Hace cosas', en: 'Does things' },
  kind: { es: 'Colectivo', en: 'Collective' },
  summary: { es: 'Resumen', en: 'Summary' },
  links: [{ label: 'Web', href: 'https://demo.example' }],
  logo: '/api/community-logo?c=demo',
  uploaded: true,
  logoKey: 'key-1',
};

describe('the one list of fields both editors draw', () => {
  it('keeps the order: name, cities, what it does, kind, summary, links, logo', () => {
    expect(FACE_FIELDS.map((field) => field.id)).toEqual([
      'name',
      'places',
      'does',
      'kind',
      'summary',
      'links',
      'logo',
    ]);
    expect(FACE_LANGS).toEqual(['es', 'en']);
  });

  it('takes its limits from the shared numbers', () => {
    const max = Object.fromEntries(FACE_FIELDS.map((field) => [field.id, field.max]));
    expect(max).toMatchObject({
      name: COMMUNITY_LIMITS.name,
      places: COMMUNITY_LIMITS.places,
      does: COMMUNITY_LIMITS.does,
      kind: COMMUNITY_LIMITS.kind,
      summary: COMMUNITY_LIMITS.summary,
      links: COMMUNITY_LIMITS.links,
    });
  });

  it('shows what it does over several lines, and the summary over more', () => {
    const rows = Object.fromEntries(FACE_FIELDS.map((field) => [field.id, field.rows]));
    expect(rows['does']).toBeGreaterThan(1);
    expect(rows['summary']).toBeGreaterThan(rows['does']!);
    expect(rows['name']).toBe(1);
    expect(rows['kind']).toBe(1);
  });
});

describe('a draft and what a save sends of it', () => {
  it('starts as the face and saves the same face', () => {
    const draft = draftOf(face);
    expect(changed(face, draft)).toBe(false);
    expect(saveOf(face, draft)).toEqual({
      community: 'demo',
      name: 'Demo',
      places: ['madrid'],
      does: { es: 'Hace cosas', en: 'Does things' },
      kind: { es: 'Colectivo', en: 'Collective' },
      summary: { es: 'Resumen', en: 'Summary' },
      links: [{ label: 'Web', href: 'https://demo.example' }],
      logo: 'key-1',
    });
  });

  it('trims the texts and sends an empty sentence as null', () => {
    const draft = { ...draftOf(face), name: '  Otro  ', does: { es: '   ', en: 'Does' } };
    const save = saveOf(face, draft);
    expect(save.name).toBe('Otro');
    expect(save.does).toEqual({ es: null, en: 'Does' });
  });

  it('sees a change in any part, but not in spaces around a text', () => {
    const base = draftOf(face);
    expect(changed(face, { ...base, name: 'Demo ' })).toBe(false);
    expect(changed(face, { ...base, name: 'Demo 2' })).toBe(true);
    expect(changed(face, { ...base, places: ['madrid', 'valencia'] })).toBe(true);
    expect(changed(face, { ...base, kind: { ...base.kind, en: 'Club' } })).toBe(true);
    expect(changed(face, { ...base, logoKey: null })).toBe(true);
  });

  it('drops a link row left empty or at its start, keeps one half done for the problems to name', () => {
    expect(
      cleanedLinks([
        { label: '', href: LINK_START },
        { label: ' ', href: '' },
        { label: 'Web', href: ' https://a.example ' },
        { label: 'Solo nombre', href: LINK_START },
      ]),
    ).toEqual([
      { label: 'Web', href: 'https://a.example' },
      { label: 'Solo nombre', href: '' },
    ]);
  });
});

describe('a sentence has no line breaks', () => {
  it('folds every break, and the spaces around it, to one space', () => {
    expect(oneLine('uno\ndos\r\n  tres')).toBe('uno dos tres');
    expect(oneLine('sin saltos')).toBe('sin saltos');
  });
});

describe('what stops a save', () => {
  it('finds nothing in a face as it stands', () => {
    expect(problemsOf(draftOf(face))).toEqual({});
  });

  it('names each empty required text, the missing city, and a half-done link', () => {
    const base = draftOf(face);
    const problems = problemsOf({
      ...base,
      name: ' ',
      places: [],
      kind: { es: '', en: 'Collective' },
      summary: { es: 'Resumen', en: '  ' },
      links: [
        { label: 'Web', href: 'http://no-https.example' },
        { label: '', href: 'https://sin-nombre.example' },
        { label: 'Larga', href: `https://${'a'.repeat(COMMUNITY_LIMITS.linkHref)}` },
        { label: 'Bien', href: 'https://bien.example' },
        { label: '', href: LINK_START },
      ],
    });
    expect(problems).toEqual({
      name: 'empty',
      places: 'places',
      'kind-es': 'empty',
      'summary-en': 'empty',
      'link-0': 'link',
      'link-1': 'link',
      'link-2': 'link',
    });
  });

  it('does not ask for what it does', () => {
    const base = draftOf(face);
    expect(problemsOf({ ...base, does: { es: '', en: '' } })).toEqual({});
  });

  it('says each problem in the words it is given', () => {
    const words = { problemEmpty: 'a', problemPlaces: 'b', problemLink: 'c' };
    expect(problemWords(words, 'empty')).toBe('a');
    expect(problemWords(words, 'places')).toBe('b');
    expect(problemWords(words, 'link')).toBe('c');
  });
});

describe('the logo an editor shows', () => {
  it('shows the one just picked', () => {
    expect(shownLogo(face, 'key-2', '/new.png')).toBe('/new.png');
  });

  it('shows what the cover has while the uploaded logo is kept', () => {
    expect(shownLogo(face, 'key-1', null)).toBe(face.logo);
  });

  it('shows none for a key that is neither picked nor the cover’s', () => {
    expect(shownLogo(face, 'key-2', null)).toBeNull();
  });

  it('shows none once the uploaded logo is taken away, and the register’s when there was none', () => {
    expect(shownLogo(face, null, null)).toBeNull();
    const plain: FaceView = { ...face, uploaded: false, logoKey: null, logo: '/register.png' };
    expect(shownLogo(plain, null, null)).toBe('/register.png');
  });
});
