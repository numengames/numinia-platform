/**
 * The browser's side of a world's description (D-124): what the server says,
 * what an editor holds, what is wrong with it, and the save — against a
 * `fetch` double.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  WORLD_LIMITS,
  cardLine,
  changed,
  draftOf,
  loadDescription,
  oneLine,
  problemsOf,
  readView,
  saveDescription,
  saveOf,
  type DescriptionView,
} from '../world-description-client';

const VIEW: DescriptionView = {
  world: 'vic-plaza',
  community: 'vic',
  title: 'Vic Plaza',
  card: { es: 'La plaza.', en: 'The square.' },
  description: 'Texto.',
  updated: '2026-12-05',
};

const reply = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('readView', () => {
  it('reads a description and refuses anything else', () => {
    expect(readView(VIEW)).toEqual(VIEW);
    expect(readView(null)).toBeUndefined();
    expect(readView([])).toBeUndefined();
    expect(readView({ ...VIEW, card: { es: 'x' } })).toBeUndefined();
    expect(readView({ ...VIEW, card: null })).toBeUndefined();
    for (const key of ['world', 'community', 'title', 'description', 'updated']) {
      expect(readView({ ...VIEW, [key]: 3 })).toBeUndefined();
    }
  });
});

describe('loadDescription', () => {
  it('asks for the world and gives the description to whoever may', async () => {
    const fetcher = vi.fn(async () => reply({ ok: true, may: true, description: VIEW }));
    expect(await loadDescription(fetcher, 'vic plaza')).toEqual(VIEW);
    expect(fetcher).toHaveBeenCalledWith('/api/world-description?world=vic%20plaza', {
      headers: { accept: 'application/json' },
    });
  });

  it('gives nothing to anyone who may not, to a failure or to an answer out of shape', async () => {
    expect(await loadDescription(async () => reply({ ok: true, may: false }), 'w')).toBeNull();
    expect(await loadDescription(async () => reply({ error: 'x' }, 503), 'w')).toBeNull();
    expect(await loadDescription(async () => reply([]), 'w')).toBeNull();
    expect(await loadDescription(async () => reply({ may: true, description: 1 }), 'w')).toBeNull();
    expect(
      await loadDescription(async () => {
        throw new Error('offline');
      }, 'w'),
    ).toBeNull();
  });
});

describe('what an editor holds', () => {
  it('chooses the card line by language, the other one when it is empty, nothing when both are', () => {
    expect(cardLine({ es: 'Hola', en: 'Hi' }, 'es')).toBe('Hola');
    expect(cardLine({ es: 'Hola', en: 'Hi' }, 'ja')).toBe('Hi');
    expect(cardLine({ es: 'Hola', en: '' }, 'pt-br')).toBe('Hola');
    expect(cardLine({ es: '', en: 'Hi' }, 'es')).toBe('Hi');
    expect(cardLine({ es: '', en: '' }, 'es')).toBeNull();
    expect(cardLine(null, 'es')).toBeNull();
    expect(cardLine(undefined, 'en')).toBeNull();
  });

  it('folds a card to one line and trims the document', () => {
    expect(oneLine(' a \n b\r\n\r\nc ')).toBe('a b c');
    expect(
      saveOf('vic-plaza', { card: { es: ' a\nb ', en: '' }, description: ' x\r\ny \n' }),
    ).toEqual({ world: 'vic-plaza', card: { es: 'a b', en: '' }, description: 'x\ny' });
  });

  it('knows when nothing was touched', () => {
    expect(changed(VIEW, draftOf(VIEW))).toBe(false);
    expect(changed(VIEW, { ...draftOf(VIEW), description: 'Texto.\n' })).toBe(false);
    expect(changed(VIEW, { ...draftOf(VIEW), description: 'Otro.' })).toBe(true);
    expect(changed(VIEW, { card: { es: 'La plaza.', en: 'Changed' }, description: 'Texto.' })).toBe(
      true,
    );
  });

  it('says what is wrong, by field', () => {
    expect(problemsOf(draftOf(VIEW))).toEqual({});
    const long = (n: number) => 'x'.repeat(n);
    expect(
      problemsOf({
        card: { es: long(WORLD_LIMITS.card + 1), en: long(WORLD_LIMITS.card + 1) },
        description: long(WORLD_LIMITS.description + 1),
      }),
    ).toEqual({ 'card-es': 'long', 'card-en': 'long', description: 'long' });
    expect(
      problemsOf({
        card: { es: long(WORLD_LIMITS.card), en: '' },
        description: long(WORLD_LIMITS.description),
      }),
    ).toEqual({});
    expect(problemsOf({ card: { es: ' ', en: '' }, description: '\n' })).toEqual({
      description: 'empty',
    });
  });
});

describe('saveDescription', () => {
  const save = saveOf('vic-plaza', draftOf(VIEW));

  it('posts the save as JSON and gives back the description as it stands, with its html', async () => {
    const fetcher = vi.fn(async () =>
      reply({ ok: true, description: VIEW, html: '<p>Texto.</p>' }),
    );
    expect(await saveDescription(fetcher, save)).toEqual({
      ok: true,
      view: VIEW,
      html: '<p>Texto.</p>',
    });
    expect(fetcher).toHaveBeenCalledWith('/api/world-description', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(save),
    });
  });

  it('names why it did not go', async () => {
    const why = async (status: number) =>
      (await saveDescription(async () => reply({ ok: false }, status), save)) as {
        problem: string;
      };
    expect((await why(400)).problem).toBe('refused');
    expect((await why(404)).problem).toBe('refused');
    expect((await why(403)).problem).toBe('forbidden');
    expect((await why(501)).problem).toBe('not-implemented');
    expect((await why(503)).problem).toBe('not-configured');
    expect((await why(502)).problem).toBe('failed');
    expect((await why(500)).problem).toBe('failed');
  });

  it('is a failure when the answer is not a description, or the network is down', async () => {
    expect(await saveDescription(async () => reply({ ok: true }), save)).toEqual({
      ok: false,
      problem: 'failed',
    });
    expect(await saveDescription(async () => reply([]), save)).toEqual({
      ok: false,
      problem: 'failed',
    });
    expect(
      await saveDescription(async () => {
        throw new Error('offline');
      }, save),
    ).toEqual({ ok: false, problem: 'failed' });
  });
});
