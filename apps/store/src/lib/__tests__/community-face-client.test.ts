/**
 * The face of a community, the browser's side (2026-12-04): what it asks, what
 * it believes of the answer, and the logo it checks before it leaves.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  DOES_MAX,
  LOGO_BYTES_MAX,
  base64Of,
  faceSave,
  loadFace,
  readFace,
  refreshCards,
  refusalOf,
  saveFace,
  uploadLogo,
  type FaceView,
} from '../community-face-client';

const FACE: FaceView = {
  communityId: 'vic',
  name: 'Vic',
  places: ['valencia', 'online'],
  does: { es: 'Hace.', en: '' },
  kind: { es: 'Estudio', en: 'Studio' },
  summary: { es: 'S', en: 'S' },
  links: [{ label: 'Web', href: 'https://vic.example' }],
  logo: '/api/community-logo?c=vic&k=ab',
  uploaded: true,
  logoKey: 'ab'.repeat(16),
};
const reply =
  (body: unknown, status = 200) =>
  async () =>
    new Response(JSON.stringify(body), { status });
const bytes = (n: number, type = 'image/png') =>
  new File([new Uint8Array(n).fill(1)], 'x', { type });

describe('reading a face', () => {
  it('takes a face whole, and nothing that is not one', () => {
    expect(readFace(FACE)).toEqual(FACE);
    expect(readFace({ ...FACE, logo: null, logoKey: null, uploaded: false })).toMatchObject({
      logo: null,
    });
    expect(readFace({ ...FACE, places: ['madrid', 7, 'online'] })?.places).toEqual([
      'madrid',
      'online',
    ]);
    expect(readFace({ ...FACE, links: [{ label: 'x', href: 7 }, FACE.links[0]] })?.links).toEqual(
      FACE.links,
    );
    for (const odd of [
      null,
      'x',
      [],
      { ...FACE, communityId: 7 },
      { ...FACE, name: 7 },
      { ...FACE, places: 'madrid' },
      { ...FACE, does: { es: 'x' } },
      { ...FACE, kind: null },
      { ...FACE, summary: 'x' },
      { ...FACE, links: 'x' },
      { ...FACE, logo: 7 },
      { ...FACE, logoKey: 7 },
      { ...FACE, uploaded: 'yes' },
    ]) {
      expect(readFace(odd), JSON.stringify(odd)).toBeUndefined();
    }
  });
});

describe('asking whether the session may edit', () => {
  it('is the face when it may, null for everything else', async () => {
    const fetcher = vi.fn(reply({ ok: true, may: true, face: FACE }));
    expect(await loadFace(fetcher, 'vic')).toEqual(FACE);
    expect(fetcher).toHaveBeenCalledWith('/api/community-face?community=vic', expect.anything());
    expect(await loadFace(reply({ ok: true, may: false }), 'vic')).toBeNull();
    expect(await loadFace(reply({ ok: true, may: true, face: 'x' }), 'vic')).toBeNull();
    expect(await loadFace(reply({ ok: true, may: true, face: FACE }, 503), 'vic')).toBeNull();
    expect(await loadFace(reply([]), 'vic')).toBeNull();
    expect(await loadFace(async () => new Response('not json'), 'vic')).toBeNull();
    expect(
      await loadFace(async () => {
        throw new Error('offline');
      }, 'vic'),
    ).toBeNull();
  });
});

describe('what a save carries', () => {
  it('is the face as it stands: a blank sentence becomes null, the logo its key', () => {
    expect(faceSave(FACE)).toEqual({
      community: 'vic',
      name: 'Vic',
      places: ['valencia', 'online'],
      does: { es: 'Hace.', en: null },
      kind: FACE.kind,
      summary: FACE.summary,
      links: FACE.links,
      logo: FACE.logoKey,
    });
  });

  it('takes what changed over it, and a logo of null removes the uploaded one', () => {
    expect(faceSave(FACE, { logo: null, kind: { es: 'K', en: 'K' } })).toMatchObject({
      logo: null,
      kind: { es: 'K', en: 'K' },
      summary: FACE.summary,
    });
    expect(DOES_MAX).toBe(110);
  });
});

describe('saving', () => {
  it('is the face as it shows now, posted as JSON', async () => {
    const fetcher = vi.fn(reply({ ok: true, face: FACE }));
    expect(await saveFace(fetcher, faceSave(FACE))).toEqual({ ok: true, face: FACE });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/community-face');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toMatchObject({ community: 'vic' });
  });

  it('is the problem in the server’s words, or «failed» when there are none', async () => {
    const refused = reply(
      { ok: false, problem: 'only whoever runs a community edits its face' },
      403,
    );
    expect(await saveFace(refused, faceSave(FACE))).toEqual({
      ok: false,
      problem: 'only whoever runs a community edits its face',
    });
    expect(await saveFace(reply({ ok: true, face: 'x' }), faceSave(FACE))).toEqual({
      ok: false,
      problem: 'failed',
    });
    expect(await saveFace(async () => new Response('<html>'), faceSave(FACE))).toEqual({
      ok: false,
      problem: 'failed',
    });
    expect(
      await saveFace(async () => {
        throw new Error('offline');
      }, faceSave(FACE)),
    ).toEqual({ ok: false, problem: 'failed' });
  });

  it('says apart that nobody runs the community yet', async () => {
    const saved = await saveFace(reply({ ok: false, problem: 'owner' }, 409), faceSave(FACE));
    expect(saved).toEqual({ ok: false, problem: 'owner' });
    expect(['owner', 'failed', 'body too large'].map(refusalOf)).toEqual([
      'owner',
      'failed',
      'refused',
    ]);
  });
});

describe('uploading a logo', () => {
  it('checks the type and the weight before anything leaves', async () => {
    const fetcher = vi.fn(reply({}));
    expect(await uploadLogo(fetcher, 'vic', bytes(10, 'image/svg+xml'))).toEqual({
      ok: false,
      why: 'type',
    });
    expect(await uploadLogo(fetcher, 'vic', bytes(LOGO_BYTES_MAX + 1))).toEqual({
      ok: false,
      why: 'size',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('sends the picture as base64 and gets its key and address', async () => {
    const fetcher = vi.fn(
      reply({ ok: true, key: 'k'.repeat(32), size: 5, src: '/api/community-logo?c=vic&k=x' }),
    );
    expect(await uploadLogo(fetcher, 'vic', bytes(LOGO_BYTES_MAX))).toEqual({
      ok: true,
      key: 'k'.repeat(32),
      src: '/api/community-logo?c=vic&k=x',
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/community-logo');
    const sent = JSON.parse(init.body as string) as {
      community: string;
      contentType: string;
      data: string;
    };
    expect(sent).toMatchObject({ community: 'vic', contentType: 'image/png' });
    expect(atob(sent.data)).toHaveLength(LOGO_BYTES_MAX);
  });

  it('says «refused» for a 400 and «failed» for the rest', async () => {
    expect(await uploadLogo(reply({ ok: false }, 400), 'vic', bytes(5))).toEqual({
      ok: false,
      why: 'refused',
    });
    expect(await uploadLogo(reply({ ok: false }, 403), 'vic', bytes(5))).toEqual({
      ok: false,
      why: 'failed',
    });
    expect(await uploadLogo(reply({ ok: true, key: 'k' }), 'vic', bytes(5))).toEqual({
      ok: false,
      why: 'failed',
    });
    expect(await uploadLogo(async () => new Response('x'), 'vic', bytes(5))).toEqual({
      ok: false,
      why: 'failed',
    });
    expect(
      await uploadLogo(
        async () => {
          throw new Error('offline');
        },
        'vic',
        bytes(5),
      ),
    ).toEqual({ ok: false, why: 'failed' });
  });

  it('writes base64 of any length', () => {
    expect(base64Of(new Uint8Array([104, 105]))).toBe('aGk=');
    expect(atob(base64Of(new Uint8Array(70_000).fill(7)))).toHaveLength(70_000);
  });
});

describe('refreshing the published cards', () => {
  it('asks again without the cache, and a failure is nothing', async () => {
    const fetcher = vi.fn(reply({}));
    await refreshCards(fetcher);
    expect(fetcher).toHaveBeenCalledWith(
      '/api/community-cards',
      expect.objectContaining({ cache: 'reload' }),
    );
    await expect(
      refreshCards(async () => {
        throw new Error('offline');
      }),
    ).resolves.toBeUndefined();
  });
});
