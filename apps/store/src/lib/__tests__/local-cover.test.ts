/**
 * A world of this machine wears the picture it serves itself; every other address is left alone.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  allowLocalImages,
  coverOfPage,
  localWorldCover,
  localWorldFace,
  titleOfPage,
  loopbackOriginOf,
  registeredAddress,
  registeredLocalWorlds,
  withLocalCover,
} from '../local-cover';
import type { WorldCard } from '../world-index';

const page = (image: string): string =>
  `<head><meta property="og:image" content="${image}" /></head>`;
const card = (extra: Partial<WorldCard> = {}): WorldCard => ({
  id: 'portfolio',
  name: 'Portfolio',
  state: null,
  inside: null,
  ais: null,
  cover: 'https://logo.example/x.png',
  url: 'http://127.0.0.1:8798/',
  community: { id: 'numen-games', name: 'Numen Games' },
  city: true,
  ...extra,
});
const answer = (body: string, ok = true) =>
  vi.fn(async () => ({ ok, text: async () => body }) as Response);

let tick = 0;
const later = (): number => (tick += 60_000);
beforeEach(() => {
  tick += 60_000;
});

describe('the origin of an address', () => {
  it('is the loopback one, with its port', () => {
    expect(loopbackOriginOf('http://127.0.0.1:8798/')).toBe('http://127.0.0.1:8798');
    expect(loopbackOriginOf('http://localhost:8800')).toBe('http://localhost:8800');
  });
  it('is nothing for a public address, an empty one or none', () => {
    expect(loopbackOriginOf('https://portfolio.numinia.com/')).toBeNull();
    expect(loopbackOriginOf('http://127.0.0.1.evil.example/')).toBeNull();
    expect(loopbackOriginOf(null)).toBeNull();
    expect(loopbackOriginOf(undefined)).toBeNull();
  });
});

describe('the picture a page names', () => {
  it('is kept when the world serves it itself', () => {
    const image = 'http://127.0.0.1:8798/a/abc.webp';
    expect(coverOfPage(page(image), 'http://127.0.0.1:8798')).toBe(image);
    expect(coverOfPage(page(`${image}?a=1&amp;b=2`), 'http://127.0.0.1:8798')).toBe(
      `${image}?a=1&b=2`,
    );
  });
  it('is dropped when it is somebody else’s, or there is none', () => {
    expect(
      coverOfPage(page('https://elsewhere.example/a.webp'), 'http://127.0.0.1:8798'),
    ).toBeNull();
    expect(coverOfPage('<head></head>', 'http://127.0.0.1:8798')).toBeNull();
  });
});

describe('the name a page gives', () => {
  it('is the og:title, unescaped', () => {
    expect(titleOfPage('<meta property="og:title" content="Fish &amp; Chips" />')).toBe(
      'Fish & Chips',
    );
  });
  it('is nothing when there is none or it is empty', () => {
    expect(titleOfPage('<head></head>')).toBeNull();
    expect(titleOfPage('<meta property="og:title" content=" " />')).toBeNull();
  });
});

describe('the face of a local world', () => {
  it('has the picture and the name the world says', async () => {
    const html = `<meta property="og:title" content="Numen Games" />${page('http://127.0.0.1:8820/a/x.webp')}`;
    expect(await localWorldFace('http://127.0.0.1:8820/', answer(html), later())).toEqual({
      cover: 'http://127.0.0.1:8820/a/x.webp',
      title: 'Numen Games',
    });
  });
  it('is empty for a public address', async () => {
    expect(await localWorldFace('https://x.numinia.com/', answer(''))).toEqual({
      cover: null,
      title: null,
    });
  });
});

describe('the cover of a local world', () => {
  it('is read from the world’s own page', async () => {
    const fetchImpl = answer(page('http://127.0.0.1:8798/a/abc.webp'));
    expect(await localWorldCover('http://127.0.0.1:8798/', fetchImpl, later())).toBe(
      'http://127.0.0.1:8798/a/abc.webp',
    );
    expect(fetchImpl).toHaveBeenCalledWith('http://127.0.0.1:8798/', expect.anything());
  });
  it('is asked once in 30 s per world', async () => {
    const fetchImpl = answer(page('http://127.0.0.1:8801/a/abc.webp'));
    const at = later();
    await localWorldCover('http://127.0.0.1:8801/', fetchImpl, at);
    await localWorldCover('http://127.0.0.1:8801/', fetchImpl, at + 1000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await localWorldCover('http://127.0.0.1:8801/', fetchImpl, at + 31_000);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  it('never asks a public address or no address', async () => {
    const fetchImpl = answer('');
    expect(await localWorldCover('https://portfolio.numinia.com/', fetchImpl)).toBeNull();
    expect(await localWorldCover(null, fetchImpl)).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('is nothing when the world answers badly or not at all', async () => {
    expect(await localWorldCover('http://127.0.0.1:8802/', answer('', false), later())).toBeNull();
    const down = vi.fn(async () => {
      throw new Error('refused');
    });
    expect(await localWorldCover('http://127.0.0.1:8803/', down, later())).toBeNull();
  });
  it('keeps the last picture while the world is down, and asks again after 5 s', async () => {
    const up = answer(page('http://127.0.0.1:8806/a/own.webp'));
    const at = later();
    await localWorldCover('http://127.0.0.1:8806/', up, at);
    const down = vi.fn(async () => {
      throw new Error('refused');
    });
    expect(await localWorldCover('http://127.0.0.1:8806/', down, at + 31_000)).toBe(
      'http://127.0.0.1:8806/a/own.webp',
    );
    await localWorldCover('http://127.0.0.1:8806/', down, at + 33_000);
    expect(down).toHaveBeenCalledTimes(1);
    await localWorldCover('http://127.0.0.1:8806/', down, at + 37_000);
    expect(down).toHaveBeenCalledTimes(2);
  });
});

describe('a card of a local world', () => {
  it('wears the world’s own picture instead of the community’s', async () => {
    const worn = await withLocalCover(
      card({ url: 'http://127.0.0.1:8804/' }),
      answer(page('http://127.0.0.1:8804/a/own.webp')),
    );
    expect(worn.cover).toBe('http://127.0.0.1:8804/a/own.webp');
  });
  it('is left as it was when the world has none, or is at a public address', async () => {
    const own = card({ url: 'http://127.0.0.1:8805/' });
    expect(await withLocalCover(own, answer('<head></head>'))).toBe(own);
    const public_ = card({ url: 'https://portfolio.numinia.com/' });
    expect(await withLocalCover(public_, answer(''))).toBe(public_);
  });
  it('uses the real fetch when none is handed in', async () => {
    const own = card({ url: null });
    expect(await withLocalCover(own)).toBe(own);
  });
});

describe('where the register enters a world', () => {
  const communities = [
    { sede: { world: 'portfolio', href: 'https://portfolio.numinia.com/' } },
    { sede: { href: 'https://nameless.numinia.com/' } },
    {
      worlds: [
        { world: 'age-of-ai', href: 'https://age-of-ai.numinia.com/' },
        { href: 'https://x.numinia.com/' },
      ],
    },
  ];
  it('says the home’s address', () => {
    expect(registeredAddress(communities, 'portfolio')).toBe('https://portfolio.numinia.com/');
  });
  it('says the address of one of the other worlds', () => {
    expect(registeredAddress(communities, 'age-of-ai')).toBe('https://age-of-ai.numinia.com/');
  });
  it('says nothing for a world the register does not hold', () => {
    expect(registeredAddress(communities, 'nowhere')).toBeNull();
  });
});

describe('the page policy of an install with worlds on this machine', () => {
  const policy = "default-src 'self'; img-src 'self' data: blob: https:; font-src 'self'";
  it('draws the images its local worlds serve', () => {
    const env = {
      LOCAL_WORLD_ORIGINS:
        'a.numinia.com=http://127.0.0.1:8798,b.numinia.com=http://127.0.0.1:8799,c.numinia.com=http://127.0.0.1:8798',
    };
    expect(allowLocalImages(policy, env)).toBe(
      "default-src 'self'; img-src 'self' data: blob: https: http://127.0.0.1:8798 http://127.0.0.1:8799; font-src 'self'",
    );
  });
  it('is untouched without local worlds', () => {
    expect(allowLocalImages(policy, {})).toBe(policy);
  });
});

describe('the register’s worlds that run on this machine', () => {
  const env = {
    LOCAL_WORLD_ORIGINS:
      'portfolio.numinia.com=http://127.0.0.1:8798,age-of-ai.numinia.com=http://127.0.0.1:8801',
  };
  const communities = [
    { sede: { world: 'portfolio', href: 'https://Portfolio.numinia.com/' } },
    { sede: { href: 'https://portfolio.numinia.com/' } },
    { sede: { world: 'elsewhere', href: 'https://elsewhere.numinia.com/' } },
    {
      worlds: [
        { world: 'age-of-ai', href: 'https://age-of-ai.numinia.com/' },
        { world: 'portfolio', href: 'https://portfolio.numinia.com/' },
        { world: 'bad', href: 'not an address' },
        { href: 'https://age-of-ai.numinia.com/' },
      ],
    },
    {},
  ];
  it('lists each once, with its domain, and leaves out every other', () => {
    expect(registeredLocalWorlds(communities, env)).toEqual([
      { id: 'portfolio', domain: 'portfolio.numinia.com' },
      { id: 'age-of-ai', domain: 'age-of-ai.numinia.com' },
    ]);
  });
  it('lists none on an install without local worlds', () => {
    expect(registeredLocalWorlds(communities, {})).toEqual([]);
  });
});
