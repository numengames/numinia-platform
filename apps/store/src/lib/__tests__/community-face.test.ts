/**
 * The face of a community, edited by whoever runs it (2026-12-04), the store's
 * half: reading what is sent, who may, and the four answers — against the
 * fixture desk, which keeps the till's rules (an owner holds
 * `manage-organization`, a member does not, the house needs no team).
 */

import { describe, expect, it, vi } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import { DESK_METHODS, type AccountDesk, type Asker, type DeskCommunityCard } from '../accounts';
import { boundAccounts } from '../accounts-source';
import { createAccountsFixtureDesk, type AccountsSeed } from '../accounts-fixture';
import { parseCommunity, type Community } from '../communities';
import { communityAccountId } from '../communities';
import { communityFromCard, logoUrl } from '../community-cards';
import {
  FACE_PROBLEMS,
  answerFace,
  answerLogo,
  answerPutFace,
  answerPutLogo,
  faceAccounts,
  faceView,
  readFaceBody,
  readLogoBody,
} from '../community-face';

const HOUSE: Asker = { wallet: `0x${'99'.repeat(20)}`, house: true };
const OWNER: Asker = { wallet: `0x${'a1'.repeat(20)}`, house: false };
const MEMBER: Asker = { wallet: `0x${'b2'.repeat(20)}`, house: false };
const STRANGER: Asker = { wallet: `0x${'c3'.repeat(20)}`, house: false };
const NOW = new Date('2026-12-04T10:00:00.000Z');
const seed = deskSeed as unknown as AccountsSeed;
const quiet = vi.fn();
const json = async (response: Response): Promise<Record<string, unknown>> =>
  (await response.json()) as Record<string, unknown>;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3];
const b64 = (bytes: readonly number[]): string => Buffer.from(bytes).toString('base64');

const vic = (extra: Record<string, unknown> = {}): Community =>
  parseCommunity('vic', {
    name: 'Vic',
    kind: { en: 'Community', es: 'Comunidad' },
    places: ['madrid'],
    summary: { en: 'A good place', es: 'Un buen sitio' },
    does: { en: 'We make worlds.', es: 'Hacemos mundos.' },
    logo: '/images/communities/vic.svg',
    links: [{ label: 'Old', href: 'https://old.example' }],
    team: 'acc_t_1',
    ...extra,
  });
const REGISTER = [vic()];

const faceBody = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  community: 'vic',
  name: 'Vic Lab',
  places: ['madrid', 'online'],
  does: { es: 'Hacemos otra cosa.', en: 'We make something else.' },
  kind: { es: 'Estudio', en: 'Studio' },
  summary: { es: 'Un estudio.\nDe verdad.', en: 'A studio.' },
  links: [{ label: 'Web', href: 'https://vic.example' }],
  logo: null,
  ...extra,
});
const post = (data: unknown, type = 'application/json'): Request =>
  new Request('https://numinia.com/api/x', {
    method: 'POST',
    headers: { 'content-type': type },
    body: typeof data === 'string' ? data : JSON.stringify(data),
  });

/** A fixture desk where OWNER runs vic, MEMBER belongs to it and STRANGER does not. */
async function scene(): Promise<AccountDesk> {
  const desk = createAccountsFixtureDesk(seed, () => NOW);
  const opened = await desk.ensureCommunityTeam(HOUSE.wallet, true, 'vic', 'Vic');
  if (!opened.ok) throw new Error('team');
  await desk.setMember(HOUSE.wallet, opened.account.id, OWNER.wallet, 'admin', true);
  await desk.setMember(HOUSE.wallet, opened.account.id, MEMBER.wallet, 'member', true);
  return desk;
}

describe('reading a face', () => {
  it('reads it whole: texts trimmed, a blank sentence becomes null, the logo is a key or null', () => {
    const key = 'a'.repeat(32);
    expect(
      readFaceBody(
        faceBody({ does: { es: '  ', en: ' Hi. ' }, logo: key, summary: { es: ' S ', en: 'S' } }),
      ),
    ).toEqual({
      ok: true,
      face: {
        community: 'vic',
        name: 'Vic Lab',
        places: ['madrid', 'online'],
        does: { es: null, en: 'Hi.' },
        kind: { es: 'Estudio', en: 'Studio' },
        summary: { es: 'S', en: 'S' },
        links: [{ label: 'Web', href: 'https://vic.example' }],
        logo: key,
      },
    });
    expect(readFaceBody(faceBody({ does: { es: null, en: null } }))).toMatchObject({
      ok: true,
      face: { does: { es: null, en: null } },
    });
  });

  it('names every field that is wrong', () => {
    expect(readFaceBody(undefined)).toEqual({
      ok: false,
      problems: [
        FACE_PROBLEMS.community,
        FACE_PROBLEMS.name,
        FACE_PROBLEMS.places,
        FACE_PROBLEMS.does,
        FACE_PROBLEMS.kind,
        FACE_PROBLEMS.summary,
        FACE_PROBLEMS.links,
        FACE_PROBLEMS.logo,
      ],
    });
    for (const [field, value, problem] of [
      ['community', 'Not An Id', FACE_PROBLEMS.community],
      ['name', '', FACE_PROBLEMS.name],
      ['name', 'a'.repeat(46), FACE_PROBLEMS.name],
      ['name', 7, FACE_PROBLEMS.name],
      ['places', [], FACE_PROBLEMS.places],
      ['places', ['nowhere'], FACE_PROBLEMS.places],
      ['places', ['madrid', 'madrid'], FACE_PROBLEMS.places],
      ['does', { es: 'a'.repeat(111), en: null }, FACE_PROBLEMS.does],
      ['kind', { es: 'a'.repeat(41), en: 'x' }, FACE_PROBLEMS.kind],
      ['summary', { es: 'a'.repeat(601), en: 'x' }, FACE_PROBLEMS.summary],
      ['links', [{ label: 'a'.repeat(31), href: 'https://vic.example' }], FACE_PROBLEMS.links],
      ['does', { es: null, en: 7 }, FACE_PROBLEMS.does],
      ['does', null, FACE_PROBLEMS.does],
      ['kind', { es: 'x' }, FACE_PROBLEMS.kind],
      ['summary', { es: 'x', en: '' }, FACE_PROBLEMS.summary],
      ['links', [{ label: 'x', href: 'http://plain.example' }], FACE_PROBLEMS.links],
      ['logo', 'nope', FACE_PROBLEMS.logo],
      ['logo', 7, FACE_PROBLEMS.logo],
    ] as const) {
      expect(
        readFaceBody(faceBody({ [field]: value })),
        `${field} ${JSON.stringify(value)}`,
      ).toEqual({
        ok: false,
        problems: [problem],
      });
    }
  });

  it('reads a logo upload: an id, one of the three types, base64 text', () => {
    expect(readLogoBody({ community: 'vic', contentType: 'image/png', data: 'AAAA' })).toEqual({
      ok: true,
      community: 'vic',
      contentType: 'image/png',
      data: 'AAAA',
    });
    expect(readLogoBody(null)).toEqual({
      ok: false,
      problems: [FACE_PROBLEMS.community, FACE_PROBLEMS.upload],
    });
    for (const sent of [
      { community: 'vic', contentType: 'image/svg+xml', data: 'AAAA' },
      { community: 'vic', contentType: 'image/png', data: 7 },
    ]) {
      expect(readLogoBody(sent)).toEqual({ ok: false, problems: [FACE_PROBLEMS.upload] });
    }
    expect(readLogoBody({ community: 'X', contentType: 'image/png', data: 'AAAA' })).toEqual({
      ok: false,
      problems: [FACE_PROBLEMS.community],
    });
  });
});

describe('where a community’s people hold their acts', () => {
  it('is the account the till derives from its id, and the older one its file may name', async () => {
    const derived = await communityAccountId('vic');
    expect(await faceAccounts(vic())).toEqual([derived, 'acc_t_1']);
    expect(await faceAccounts(vic({ team: undefined }))).toEqual([derived]);
    expect(await faceAccounts(vic({ team: derived }))).toEqual([derived]);
  });
});

describe('the face as it shows now', () => {
  const card = (extra: Partial<DeskCommunityCard> = {}): DeskCommunityCard => ({
    communityId: 'vic',
    name: 'Vic',
    kind: { es: 'Estudio', en: 'Studio' },
    summary: { es: 'S', en: 'S' },
    places: ['madrid'],
    links: [],
    published: true,
    editedBy: HOUSE.wallet,
    editedAt: NOW.toISOString(),
    ...extra,
  });

  it('is the register’s when no card is there, the logo as its own file', () => {
    expect(faceView(vic(), [])).toEqual({
      communityId: 'vic',
      name: 'Vic',
      places: ['madrid'],
      does: { es: 'Hacemos mundos.', en: 'We make worlds.' },
      kind: { es: 'Comunidad', en: 'Community' },
      summary: { es: 'Un buen sitio', en: 'A good place' },
      links: [{ label: 'Old', href: 'https://old.example' }],
      logo: '/images/communities/vic.svg',
      uploaded: false,
      logoKey: null,
    });
    expect(faceView(vic({ does: undefined, logo: undefined }), []).does).toEqual({
      es: '',
      en: '',
    });
    expect(faceView(vic({ logo: undefined }), []).logo).toBeNull();
  });

  it('has the card over it: its sentence per language, its uploaded logo', () => {
    const key = 'b'.repeat(32);
    expect(faceView(vic(), [card({ does: { es: 'Otra.', en: null }, logo: key })])).toMatchObject({
      does: { es: 'Otra.', en: 'We make worlds.' },
      kind: { es: 'Estudio', en: 'Studio' },
      logo: logoUrl('vic', key),
      uploaded: true,
      logoKey: key,
    });
    expect(
      faceView(vic({ does: undefined }), [card({ does: { es: null, en: 'Only.' } })]).does,
    ).toEqual({
      es: 'Only.',
      en: 'Only.',
    });
    expect(faceView(vic(), [card({ does: { es: null, en: null }, logo: null })])).toMatchObject({
      does: { es: 'Hacemos mundos.', en: 'We make worlds.' },
      uploaded: false,
    });
    expect(faceView(vic(), [card({ communityId: 'other' })]).kind.es).toBe('Comunidad');
  });

  it('is built from a card alone for a community the register lacks', () => {
    const born = communityFromCard(
      card({ communityId: 'born', does: { es: 'Hola.', en: null }, logo: 'c'.repeat(32) }),
    );
    expect(born).toMatchObject({
      does: { es: 'Hola.', en: 'Hola.' },
      logo: logoUrl('born', 'c'.repeat(32)),
      logoGround: 'dark',
    });
    expect(communityFromCard(card())).toMatchObject({ does: undefined, logo: undefined });
  });
});

describe('GET /api/community-face', () => {
  it('says no to no session, to a bad id and to a community nobody knows, without asking the till', async () => {
    const desk = await scene();
    for (const [asker, id] of [
      [null, 'vic'],
      [OWNER, null],
      [OWNER, 'Not An Id'],
      [OWNER, 'nowhere'],
    ] as const) {
      const out = await answerFace(desk, asker, REGISTER, id, quiet);
      expect(await json(out), `${String(id)}`).toEqual({ ok: true, may: false });
      expect(out.headers.get('cache-control')).toBe('private, no-store');
    }
  });

  it('says yes, and shows the face, to the owner and the house; no to a member and a stranger', async () => {
    const desk = await scene();
    for (const asker of [OWNER, HOUSE]) {
      const out = await json(await answerFace(desk, asker, REGISTER, 'vic', quiet));
      expect(out).toMatchObject({
        ok: true,
        may: true,
        face: { communityId: 'vic', does: { es: 'Hacemos mundos.' }, uploaded: false },
      });
    }
    for (const asker of [MEMBER, STRANGER]) {
      expect(
        await json(await answerFace(desk, asker, REGISTER, 'vic', quiet)),
        asker.wallet,
      ).toEqual({
        ok: true,
        may: false,
      });
    }
  });

  it('lets the house into a community the register lacks but a published card opened, and the owner too', async () => {
    const desk = await scene();
    await desk.putCommunityCard(HOUSE.wallet, true, {
      communityId: 'born',
      name: 'Born',
      kind: { es: 'Nueva', en: 'New' },
      summary: { es: 'Nueva.', en: 'New.' },
      places: ['online'],
      links: [],
      published: true,
    });
    expect(await json(await answerFace(desk, HOUSE, REGISTER, 'born', quiet))).toMatchObject({
      may: true,
      face: { name: 'Born' },
    });
    expect(await json(await answerFace(desk, OWNER, REGISTER, 'born', quiet))).toMatchObject({
      may: false,
    });
  });

  it('says 503 without a till, or with one that cannot', async () => {
    expect((await answerFace(null, OWNER, REGISTER, 'vic', quiet)).status).toBe(503);
    const old = { editCommunityFace: undefined } as unknown as AccountDesk;
    expect((await answerFace(old, OWNER, REGISTER, 'vic', quiet)).status).toBe(503);
  });

  it('is not fooled by a till that fails or answers oddly: no cards, no access, no editing', async () => {
    const desk = await scene();
    const broken = {
      ...desk,
      communityCards: async () => {
        throw new Error('down');
      },
      access: async () => ({ nonsense: true }),
    } as unknown as AccountDesk;
    expect(await json(await answerFace(broken, OWNER, REGISTER, 'vic', quiet))).toEqual({
      ok: true,
      may: false,
    });
    const without = { ...desk, communityCards: undefined } as unknown as AccountDesk;
    expect(await json(await answerFace(without, HOUSE, REGISTER, 'vic', quiet))).toMatchObject({
      may: true,
    });
    const refusing = {
      ...desk,
      communityCards: async () => ({ ok: false, problems: ['no'] }),
    } as unknown as AccountDesk;
    expect(await json(await answerFace(refusing, HOUSE, REGISTER, 'vic', quiet))).toMatchObject({
      may: true,
    });
  });
});

describe('POST /api/community-face', () => {
  it('refuses with 403 a session that is none, before the body is read', async () => {
    const request = post('not even json');
    const out = await answerPutFace(await scene(), null, REGISTER, request, quiet);
    expect(out.status).toBe(403);
    expect(request.bodyUsed).toBe(false);
  });

  it('answers 415, 413 and 400 for a body that is not what it should be', async () => {
    const desk = await scene();
    const put = (request: Request) => answerPutFace(desk, OWNER, REGISTER, request, quiet);
    expect((await put(post('{}', 'text/plain'))).status).toBe(415);
    expect((await put(new Request('https://numinia.com/api/x', { method: 'POST' }))).status).toBe(
      415,
    );
    expect((await put(post('not json'))).status).toBe(400);
    expect(
      (await put(post(faceBody({ summary: { es: 'x'.repeat(40_000), en: 'y' } })))).status,
    ).toBe(413);
    const declared = new Request('https://numinia.com/api/x', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '99999' },
      body: '{}',
    });
    expect((await put(declared)).status).toBe(413);
    const out = await put(post(faceBody({ kind: null })));
    expect(out.status).toBe(400);
    expect(await json(out)).toMatchObject({ ok: false, problem: FACE_PROBLEMS.kind });
  });

  it('says 503 without a till, 404 for a community nobody knows, 403 for whoever does not run it', async () => {
    const desk = await scene();
    expect((await answerPutFace(null, OWNER, REGISTER, post(faceBody()), quiet)).status).toBe(503);
    const unknown = await answerPutFace(
      desk,
      OWNER,
      REGISTER,
      post(faceBody({ community: 'x' })),
      quiet,
    );
    expect(unknown.status).toBe(404);
    expect(await json(unknown)).toMatchObject({ problem: FACE_PROBLEMS.unknown });
    for (const asker of [MEMBER, STRANGER]) {
      const out = await answerPutFace(desk, asker, REGISTER, post(faceBody()), quiet);
      expect(out.status, asker.wallet).toBe(403);
      expect(await json(out)).toMatchObject({ problem: FACE_PROBLEMS.notYours });
    }
    expect((await desk.communityCards(true)) as unknown).toEqual({ ok: true, cards: [] });
  });

  it('lets the owner write it, name and cities too, shows it at once, and keeps the publication', async () => {
    const desk = await scene();
    const out = await answerPutFace(desk, OWNER, REGISTER, post(faceBody()), quiet);
    expect(out.status).toBe(200);
    expect(await json(out)).toMatchObject({
      ok: true,
      face: {
        name: 'Vic Lab',
        places: ['madrid', 'online'],
        does: { es: 'Hacemos otra cosa.', en: 'We make something else.' },
        kind: { es: 'Estudio', en: 'Studio' },
        links: [{ label: 'Web', href: 'https://vic.example' }],
      },
    });
    expect(await desk.communityCards(false)).toMatchObject({
      ok: true,
      cards: [
        {
          communityId: 'vic',
          name: 'Vic Lab',
          places: ['madrid', 'online'],
          published: true,
          editedBy: OWNER.wallet,
        },
      ],
    });
    // The house writes the same community too, with no team needed.
    const again = await answerPutFace(
      desk,
      HOUSE,
      REGISTER,
      post(faceBody({ does: { es: null, en: null } })),
      quiet,
    );
    expect(await json(again)).toMatchObject({ face: { does: { es: 'Hacemos mundos.' } } });
  });

  it('writes a first card with the name and the cities sent, and the register’s publication', async () => {
    const desk = await scene();
    const bare = parseCommunity('bare', {
      name: 'Bare',
      kind: { en: 'k', es: 'k' },
      places: ['online'],
      summary: { en: 's', es: 's' },
      visibility: 'house',
    });
    const out = await answerPutFace(
      desk,
      HOUSE,
      [{ ...bare, places: [] }],
      post(faceBody({ community: 'bare', name: 'Bare Club', places: ['mesa'] })),
      quiet,
    );
    expect(out.status).toBe(200);
    expect(await desk.communityCards(true)).toMatchObject({
      cards: [{ communityId: 'bare', name: 'Bare Club', places: ['mesa'], published: false }],
    });
  });

  it('turns the till’s refusal into 400 (the body) or 403 (the asker), and logs the write once', async () => {
    const desk = await scene();
    const log = vi.fn();
    const refusing = (problems: string[]) =>
      ({
        ...desk,
        editCommunityFace: async () => ({ ok: false, problems }),
      }) as unknown as AccountDesk;
    const bad = await answerPutFace(
      desk,
      OWNER,
      REGISTER,
      post(faceBody({ logo: 'f'.repeat(32) })),
      quiet,
    );
    expect(bad.status).toBe(400);
    expect(await json(bad)).toMatchObject({ problem: 'this community has no such logo' });
    for (const [problems, status] of [
      [['this wallet is not a member of that organization'], 403],
      [['this needs manage-organization'], 403],
      [['only the house'], 403],
      [['owner'], 409],
      [['something else'], 400],
      [[], 400],
    ] as const) {
      const out = await answerPutFace(
        refusing([...problems]),
        OWNER,
        REGISTER,
        post(faceBody()),
        quiet,
      );
      expect(out.status, problems[0]).toBe(status);
    }
    await answerPutFace(desk, OWNER, REGISTER, post(faceBody()), log);
    expect(
      log.mock.calls.filter(([event]) => (event as { kind?: string }).kind === 'community-face'),
    ).toEqual([[{ level: 'info', kind: 'community-face', action: 'put', community: 'vic' }]]);
  });

  it('says 502 when the till fails or answers oddly, and 503 when it cannot', async () => {
    const desk = await scene();
    const failing = {
      ...desk,
      editCommunityFace: async () => {
        throw new Error('down');
      },
    } as unknown as AccountDesk;
    expect((await answerPutFace(failing, OWNER, REGISTER, post(faceBody()), quiet)).status).toBe(
      502,
    );
    const odd = {
      ...desk,
      editCommunityFace: async () => ({ ok: true }),
    } as unknown as AccountDesk;
    expect((await answerPutFace(odd, OWNER, REGISTER, post(faceBody()), quiet)).status).toBe(502);
    const old = { ...desk, editCommunityFace: undefined } as unknown as AccountDesk;
    expect((await answerPutFace(old, OWNER, REGISTER, post(faceBody()), quiet)).status).toBe(503);
  });
});

describe('a logo: upload, name it in the face, serve it', () => {
  const upload = (extra: Record<string, unknown> = {}): Request =>
    post({ community: 'vic', contentType: 'image/png', data: b64(PNG), ...extra });

  it('refuses a session that is none before the body, and whoever does not run the community', async () => {
    const desk = await scene();
    const request = upload();
    expect((await answerPutLogo(desk, null, REGISTER, request, quiet)).status).toBe(403);
    expect(request.bodyUsed).toBe(false);
    for (const asker of [MEMBER, STRANGER]) {
      expect(
        (await answerPutLogo(desk, asker, REGISTER, upload(), quiet)).status,
        asker.wallet,
      ).toBe(403);
    }
    expect(
      (await answerPutLogo(desk, OWNER, REGISTER, upload({ community: 'x' }), quiet)).status,
    ).toBe(404);
  });

  it('answers 415, 413 and 400 for a body that is not what it should be', async () => {
    const desk = await scene();
    const put = (request: Request) => answerPutLogo(desk, OWNER, REGISTER, request, quiet);
    expect((await put(post('{}', 'text/plain'))).status).toBe(415);
    expect((await put(post('{'))).status).toBe(400);
    expect((await put(post({ data: 'A'.repeat(300_000) }))).status).toBe(413);
    const declared = new Request('https://numinia.com/api/x', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '999999' },
      body: '{}',
    });
    expect((await put(declared)).status).toBe(413);
    const out = await put(upload({ contentType: 'image/svg+xml' }));
    expect(out.status).toBe(400);
    expect(await json(out)).toMatchObject({ problem: FACE_PROBLEMS.upload });
    // A picture the till does not believe: SVG bytes under a PNG label.
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');
    expect((await put(upload({ data: svg }))).status).toBe(400);
  });

  it('keeps the picture under its key, which a saved face then names; the picture is served public and immutable', async () => {
    const desk = await scene();
    const put = await json(await answerPutLogo(desk, OWNER, REGISTER, upload(), quiet));
    expect(put).toMatchObject({ ok: true, size: PNG.length });
    const key = put['key'] as string;
    expect(put['src']).toBe(logoUrl('vic', key));
    const saved = await answerPutFace(desk, OWNER, REGISTER, post(faceBody({ logo: key })), quiet);
    expect(await json(saved)).toMatchObject({
      face: { logo: logoUrl('vic', key), uploaded: true },
    });
    const served = await answerLogo(desk, 'vic', key, quiet);
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('image/png');
    expect(served.headers.get('x-content-type-options')).toBe('nosniff');
    expect(served.headers.get('cache-control')).toContain('immutable');
    expect(served.headers.get('content-security-policy')).toContain('sandbox');
    expect([...new Uint8Array(await served.arrayBuffer())]).toEqual(PNG);
    // The house uploads too.
    expect((await answerPutLogo(desk, HOUSE, REGISTER, upload(), quiet)).status).toBe(200);
  });

  it('turns the till’s refusal into 400 or 403, and logs the upload once', async () => {
    const desk = await scene();
    const refusing = (problems: string[]) =>
      ({
        ...desk,
        putCommunityLogo: async () => ({ ok: false, problems }),
      }) as unknown as AccountDesk;
    expect((await answerPutLogo(refusing(['x']), OWNER, REGISTER, upload(), quiet)).status).toBe(
      400,
    );
    expect(
      (
        await answerPutLogo(
          refusing(['this needs manage-organization']),
          OWNER,
          REGISTER,
          upload(),
          quiet,
        )
      ).status,
    ).toBe(403);
    const log = vi.fn();
    await answerPutLogo(desk, OWNER, REGISTER, upload(), log);
    expect(log).toHaveBeenCalledWith({
      level: 'info',
      kind: 'community-face',
      action: 'logo',
      community: 'vic',
    });
  });

  it('says 503 when the till cannot, 502 when it fails', async () => {
    const desk = await scene();
    expect((await answerPutLogo(null, OWNER, REGISTER, upload(), quiet)).status).toBe(503);
    const old = { ...desk, putCommunityLogo: undefined } as unknown as AccountDesk;
    expect((await answerPutLogo(old, OWNER, REGISTER, upload(), quiet)).status).toBe(503);
    const failing = {
      ...desk,
      putCommunityLogo: async () => {
        throw new Error('down');
      },
    } as unknown as AccountDesk;
    expect((await answerPutLogo(failing, OWNER, REGISTER, upload(), quiet)).status).toBe(502);
  });

  it('serves nothing for a bad id or key, nor for a picture nobody uploaded', async () => {
    const desk = await scene();
    for (const [id, key] of [
      [null, 'a'.repeat(32)],
      ['Not An Id', 'a'.repeat(32)],
      ['vic', null],
      ['vic', 'nope'],
      ['vic', 'a'.repeat(32)],
    ] as const) {
      expect((await answerLogo(desk, id, key, quiet)).status, `${String(id)} ${String(key)}`).toBe(
        404,
      );
    }
    expect((await answerLogo(null, 'vic', 'a'.repeat(32), quiet)).status).toBe(503);
    const old = { ...desk, communityLogo: undefined } as unknown as AccountDesk;
    expect((await answerLogo(old, 'vic', 'a'.repeat(32), quiet)).status).toBe(503);
    const failing = {
      ...desk,
      communityLogo: async () => {
        throw new Error('down');
      },
    } as unknown as AccountDesk;
    expect((await answerLogo(failing, 'vic', 'a'.repeat(32), quiet)).status).toBe(502);
  });
});

describe('a till older than the store (boundAccounts)', () => {
  const all = (): Record<string, unknown> =>
    Object.fromEntries(DESK_METHODS.map((method) => [method, vi.fn(async () => ({ ok: true }))]));
  const without = (): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(all()).filter(
        ([method]) => !['editCommunityFace', 'putCommunityLogo', 'communityLogo'].includes(method),
      ),
    );

  it('is still a desk without the face’s three methods, and passes each through once the till has them', async () => {
    const old = boundAccounts(without());
    expect(old).not.toBeNull();
    const face = { communityId: 'vic' } as never;
    await expect(old?.editCommunityFace(OWNER.wallet, false, 'acc', face)).rejects.toThrow(
      /does not implement/,
    );
    await expect(
      old?.putCommunityLogo(OWNER.wallet, false, 'acc', 'vic', 'image/png', 'AAAA'),
    ).rejects.toThrow(/does not implement/);
    await expect(old?.communityLogo('vic', 'a'.repeat(32))).rejects.toThrow(/does not implement/);
    const binding = all();
    const desk = boundAccounts(binding);
    await desk?.editCommunityFace(OWNER.wallet, false, 'acc', face);
    await desk?.putCommunityLogo(OWNER.wallet, false, 'acc', 'vic', 'image/png', 'AAAA');
    await desk?.communityLogo('vic', 'a'.repeat(32));
    expect(binding['editCommunityFace']).toHaveBeenCalledWith(OWNER.wallet, false, 'acc', face);
    expect(binding['putCommunityLogo']).toHaveBeenCalledWith(
      OWNER.wallet,
      false,
      'acc',
      'vic',
      'image/png',
      'AAAA',
    );
    expect(binding['communityLogo']).toHaveBeenCalledWith('vic', 'a'.repeat(32));
  });
});
