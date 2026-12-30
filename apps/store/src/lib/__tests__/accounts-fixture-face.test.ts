/**
 * The face of a community in the fixture desk (2026-12-04): the doors — the
 * house, an owner, a member, a stranger — and the picture's own bytes. It
 * keeps the till's rules (apps/till test/community-face.test.ts).
 */

import { describe, expect, it } from 'vitest';
import deskSeed from '../../../fixtures/accounts/desk.json';
import type { AccountDesk, DeskCommunityFaceInput } from '../accounts';
import { createAccountsFixtureDesk, type AccountsSeed } from '../accounts-fixture';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const HOUSE = wallet('99');
const OWNER = wallet('a1');
const MEMBER = wallet('b2');
const STRANGER = wallet('c3');
const seed = deskSeed as unknown as AccountsSeed;
const b64 = (bytes: readonly number[]): string => Buffer.from(bytes).toString('base64');
const PNG = b64([0x89, 0x50, 0x4e, 0x47, 1]);
const JPEG = b64([0xff, 0xd8, 0xff, 0xe0]);
const WEBP = b64([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

const face = (extra: Partial<DeskCommunityFaceInput> = {}): DeskCommunityFaceInput => ({
  communityId: 'vic',
  name: 'Vic',
  places: ['madrid'],
  does: { es: 'Hace.', en: null },
  kind: { es: 'Estudio', en: 'Studio' },
  summary: { es: 'S', en: 'S' },
  links: [],
  logo: null,
  base: { published: true },
  ...extra,
});

async function scene(): Promise<{ desk: AccountDesk; account: string }> {
  const desk = createAccountsFixtureDesk(seed, () => NOW);
  const opened = await desk.ensureCommunityTeam(HOUSE, true, 'vic', 'Vic');
  if (!opened.ok) throw new Error('team');
  const invite = await desk.inviteOwner(HOUSE, true, 'vic', 'Vic');
  if (!invite.ok) throw new Error('invitation');
  expect(await desk.acceptInvitation(OWNER, invite.token)).toMatchObject({
    ok: true,
    accountId: opened.account.id,
  });
  await desk.setMember(HOUSE, opened.account.id, MEMBER, 'member', true);
  return { desk, account: opened.account.id };
}

describe('the seeded test administrator of TRGCON', () => {
  const TRGCON = 'acc_t_5e256854e4bd0fe5f8820971f9d8a888';
  const ADMIN = '0x98c9c09392daf0a9dc9b6b2bbad8874393bf6e1f';
  const NO_TEAM = '0x013079d459f1b1d0ad5f0968cb8ade6f11f5b59f';

  it('may write TRGCON’s face from the seed alone, and a wallet with no team may not', async () => {
    const desk = createAccountsFixtureDesk(seed, () => NOW);
    const hidden = face({ communityId: 'trgcon', base: { published: false } });
    expect(await desk.editCommunityFace(ADMIN, false, TRGCON, hidden)).toMatchObject({
      ok: true,
      card: { editedBy: ADMIN },
    });
    expect(
      await desk.editCommunityFace(NO_TEAM, false, TRGCON, face({ communityId: 'trgcon' })),
    ).toMatchObject({ ok: false });
  });
});

describe('the doors', () => {
  it('lets the house and an owner write a face, and nobody else', async () => {
    const { desk, account } = await scene();
    expect(await desk.editCommunityFace(OWNER, false, account, face())).toMatchObject({
      ok: true,
      card: { editedBy: OWNER, does: { es: 'Hace.', en: null } },
    });
    expect(await desk.editCommunityFace(HOUSE, true, 'acc_t_none', face())).toMatchObject({
      ok: true,
    });
    for (const who of [MEMBER, STRANGER]) {
      expect(await desk.editCommunityFace(who, false, account, face()), who).toMatchObject({
        ok: false,
      });
    }
    expect(await desk.editCommunityFace('nobody', 'yes' as never, account, face())).toMatchObject({
      ok: false,
    });
    expect(
      await desk.putCommunityLogo(MEMBER, false, account, 'vic', 'image/png', PNG),
    ).toMatchObject({ ok: false });
    expect(
      await desk.putCommunityLogo('nobody', 'yes' as never, account, 'vic', 'image/png', PNG),
    ).toMatchObject({ ok: false });
  });

  it('writes the name and the cities each time, keeps the publication, and the house saving it whole keeps the face', async () => {
    const { desk, account } = await scene();
    await desk.editCommunityFace(OWNER, false, account, face());
    await desk.editCommunityFace(
      OWNER,
      false,
      account,
      face({ name: 'Other', places: ['online', 'mesa'], base: { published: false } }),
    );
    expect(await desk.communityCards(true)).toMatchObject({
      cards: [{ name: 'Other', places: ['online', 'mesa'], published: true }],
    });
    await desk.putCommunityCard(HOUSE, true, {
      communityId: 'vic',
      name: 'Vic 2',
      kind: { es: 'K', en: 'K' },
      summary: { es: 'S', en: 'S' },
      places: ['madrid'],
      links: [],
      published: true,
    });
    expect(await desk.communityCards(true)).toMatchObject({
      cards: [{ name: 'Vic 2', does: { es: 'Hace.', en: null } }],
    });
  });
});

describe('the pictures', () => {
  it('keeps each by its content’s key, judged by its own first bytes, and serves it by community and key', async () => {
    const { desk, account } = await scene();
    const keys: string[] = [];
    for (const [type, data] of [
      ['image/png', PNG],
      ['image/jpeg', JPEG],
      ['image/webp', WEBP],
    ] as const) {
      const put = await desk.putCommunityLogo(OWNER, false, account, 'vic', type, data);
      if (!put.ok) throw new Error(put.problems.join());
      expect(put.key).toMatch(/^[0-9a-f]{32}$/);
      keys.push(put.key);
      expect(await desk.communityLogo('vic', put.key)).toEqual({
        ok: true,
        contentType: type,
        data,
      });
    }
    expect(new Set(keys).size).toBe(3);
    expect(await desk.communityLogo('other', keys[0] as string)).toMatchObject({ ok: false });
    expect(await desk.communityLogo('vic', 7 as never)).toMatchObject({ ok: false });
    expect(await desk.communityLogo(7 as never, keys[0] as string)).toMatchObject({ ok: false });
  });

  it('refuses what is not a PNG, JPEG or WebP of at most 200 KB, whatever it says it is', async () => {
    const { desk, account } = await scene();
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');
    const riff = b64([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]);
    const big = b64([0x89, 0x50, 0x4e, 0x47, ...Array.from({ length: 204_800 }, () => 1)]);
    for (const [type, data] of [
      ['image/png', svg],
      ['image/svg+xml', svg],
      ['image/jpeg', PNG],
      ['image/webp', riff],
      ['image/png', big],
      ['image/png', 'not base64!'],
      ['image/png', 'AAA'],
      ['image/png', 7],
    ] as const) {
      expect(
        await desk.putCommunityLogo(OWNER, false, account, 'vic', type, data as string),
        `${type} ${String(data).slice(0, 8)}`,
      ).toMatchObject({ ok: false });
    }
    expect(
      await desk.putCommunityLogo(OWNER, false, account, 'Not An Id', 'image/png', PNG),
    ).toMatchObject({ ok: false });
  });

  it('shows a logo only once a face names it, refuses one never uploaded, and drops the others on save', async () => {
    const { desk, account } = await scene();
    expect(
      await desk.editCommunityFace(OWNER, false, account, face({ logo: 'a'.repeat(32) })),
    ).toMatchObject({
      ok: false,
    });
    const first = await desk.putCommunityLogo(OWNER, false, account, 'vic', 'image/png', PNG);
    const second = await desk.putCommunityLogo(OWNER, false, account, 'vic', 'image/jpeg', JPEG);
    if (!first.ok || !second.ok) throw new Error('upload');
    await desk.editCommunityFace(OWNER, false, account, face({ logo: second.key }));
    expect(await desk.communityLogo('vic', first.key)).toMatchObject({ ok: false });
    expect(await desk.communityLogo('vic', second.key)).toMatchObject({ ok: true });
    await desk.editCommunityFace(OWNER, false, account, face({ logo: null }));
    expect(await desk.communityLogo('vic', second.key)).toMatchObject({ ok: false });
  });
});
