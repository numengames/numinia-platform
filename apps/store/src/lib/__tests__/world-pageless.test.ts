/**
 * A world only the register names has no page of its own (/mundos/<id>/ is a
 * 404): nothing links there. It goes to its published address, or nowhere.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { cartaDeMundo } from '../../components/mundos/world-carta';
import { markPagelessWorlds } from '../community-world';
import { worldLink } from '../mundos';
import type { WorldCard } from '../world-index';

const card = (id: string, extra: Partial<WorldCard> = {}): WorldCard => ({
  id,
  name: id,
  state: null,
  inside: null,
  ais: null,
  cover: null,
  url: `https://${id}.example/`,
  community: { id: 'arcasiles', name: 'Arcasiles' },
  city: false,
  ...extra,
});

describe('worldLink', () => {
  it('is the world’s page when it has one, whatever its state', () => {
    expect(worldLink('es', card('a'))).toBe('/es/mundos/a/');
    expect(worldLink('en', card('a', { page: true, url: null }))).toBe('/mundos/a/');
  });

  it('is the published address when there is no page', () => {
    expect(worldLink('es', card('a', { page: false }))).toBe('https://a.example/');
  });

  it('is nothing when there is neither', () => {
    expect(worldLink('es', card('a', { page: false, url: null }))).toBeNull();
    expect(worldLink('es', card('a', { page: false, url: 'javascript:alert(1)' }))).toBeNull();
  });
});

describe('markPagelessWorlds', () => {
  it('marks only the worlds the fleet does not have', async () => {
    const fleet = async () => new Set(['listed', 'unplaced']);
    const marked = await markPagelessWorlds(
      [card('listed'), card('unplaced'), card('named-only')],
      [card('listed')],
      fleet,
    );
    expect(marked.map(({ id, page }) => [id, page])).toEqual([
      ['listed', undefined],
      ['unplaced', undefined],
      ['named-only', false],
    ]);
  });

  it('reads the fleet once, and not at all when the index lists every world', async () => {
    const fleet = vi.fn(async () => new Set<string>());
    await markPagelessWorlds([card('a')], [card('a')], fleet);
    expect(fleet).not.toHaveBeenCalled();
    await markPagelessWorlds([card('b'), card('c')], [], fleet);
    expect(fleet).toHaveBeenCalledTimes(1);
  });

  it('keeps the links when the fleet cannot be read: the page is then served', async () => {
    const down = async (): Promise<ReadonlySet<string>> => {
      throw new Error('down');
    };
    const [marked] = await markPagelessWorlds([card('a')], [], down);
    expect(marked?.page).toBeUndefined();
  });
});

describe('a pageless world on its card', () => {
  it('never names the missing page', () => {
    const published = cartaDeMundo({ card: card('a', { page: false }), locale: 'es' });
    expect(published.href).toBe('https://a.example/');
    const nowhere = cartaDeMundo({ card: card('a', { page: false, url: null }), locale: 'es' });
    expect(nowhere.href).toBeNull();
    expect(JSON.stringify(nowhere.carta)).not.toContain('/mundos/');
  });

  const source = (path: string): string =>
    readFileSync(new URL(`../../components/${path}`, import.meta.url), 'utf8');

  it('is what the card, the sphere and the loader use', () => {
    const carta = source('mundos/WorldCartaV1.astro');
    expect(carta).toContain('const href = worldLink(locale, card);');
    expect(carta).not.toContain('worldHref');
    const page = source('communities/CommunityWorldsPage.astro');
    expect(page).toContain('worldLink(locale, world)');
    expect(page).not.toContain('worldHref');
    expect(source('communities/community-worlds-load.ts')).toContain('markPagelessWorlds(');
  });
});
