/**
 * The face of a community, written by whoever runs it (2026-12-04): the pure
 * rules, migration 0030 on the D1 shim, and the account desk as numinia.com's
 * binding calls it. One describe per rule or per door.
 */

import { describe, expect, it } from 'vitest';
import {
  COMMUNITY_CARD_PROBLEMS,
  COMMUNITY_LOGO_MAX_BYTES,
  readCardDoes,
  readCommunityFace,
  readLogoKey,
  readLogoUpload,
} from '../src/lib/community-cards';
import { communityAccountId } from '../src/lib/community-teams';
import { ORG_PROBLEMS } from '../src/lib/organizations';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const PABLO = wallet('ab');
const MARIA = wallet('cd');
const STRANGER = wallet('ef');
const HOUSE = wallet('99');
const ctx = {} as ExecutionContext;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50];
const b64 = (bytes: readonly number[], padTo = 0): string =>
  Buffer.from([
    ...bytes,
    ...Array.from({ length: Math.max(0, padTo - bytes.length) }, () => 7),
  ]).toString('base64');

const face = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  communityId: 'arcasiles',
  name: 'Arcasiles',
  places: ['valencia'],
  does: { es: 'Hacemos mundos.', en: 'We make worlds.' },
  kind: { es: 'Estudio', en: 'Studio' },
  summary: { es: 'Un estudio.', en: 'A studio.' },
  links: [{ label: 'Site', href: 'https://numen.games/' }],
  logo: null,
  base: { published: true },
  ...over,
});

function scene() {
  const shim = migratedTill();
  return { ...shim, desk: new AccountDesk(ctx, { TILL_DB: shim.db }) };
}
type Scene = ReturnType<typeof scene>;

/** A community's own account (the one the till derives): PABLO owns it, MARIA is a plain member. */
async function team(s: Scene): Promise<string> {
  const invited = await s.desk.inviteOwner(HOUSE, true, 'arcasiles', 'Arcasiles', 'a@example.test');
  if (!invited.ok) throw new Error(invited.problems.join());
  const accepted = await s.desk.acceptInvitation(PABLO, invited.token);
  if (!accepted.ok) throw new Error(accepted.problems.join());
  const id = await communityAccountId('arcasiles');
  const added = await s.desk.setMember(PABLO, id, MARIA, 'member');
  if (!added.ok) throw new Error(added.problems.join());
  return id;
}

const cardOf = (answer: Awaited<ReturnType<AccountDesk['editCommunityFace']>>) => {
  if (!answer.ok) throw new Error(answer.problems.join());
  return answer.card;
};

const rows = (s: Scene, table: string): Record<string, unknown>[] =>
  s.sqlite
    .prepare(`SELECT * FROM ${table}`)
    .all()
    .map((row) => ({ ...row }));

describe('the rules of a face', () => {
  it('reads what a community does: a sentence of up to 110 characters, or null, in each language', () => {
    expect(readCardDoes({ es: ' Hola. ', en: null })).toEqual({ es: 'Hola.', en: null });
    expect(readCardDoes({ es: '   ', en: 'a'.repeat(110) })).toEqual({
      es: null,
      en: 'a'.repeat(110),
    });
    for (const value of [
      { es: 'a'.repeat(111), en: null },
      { es: 'a\nb', en: null },
      { es: 7, en: null },
      { es: null },
      { en: null },
      null,
      'Hola',
      [],
      undefined,
    ]) {
      expect(readCardDoes(value), JSON.stringify(value)).toBeUndefined();
    }
  });

  it('reads a logo key: 32 lowercase hex digits', () => {
    expect(readLogoKey('0123456789abcdef0123456789abcdef')).toBe(
      '0123456789abcdef0123456789abcdef',
    );
    for (const value of [
      '',
      'ABCDEF0123456789abcdef0123456789',
      'a'.repeat(31),
      'g'.repeat(32),
      7,
      null,
    ]) {
      expect(readLogoKey(value), String(value)).toBeUndefined();
    }
  });

  it('reads a whole face, or names every field that is wrong', () => {
    expect(readCommunityFace(face({ does: { es: ' Hola ', en: '' } }))).toEqual({
      ok: true,
      face: {
        communityId: 'arcasiles',
        name: 'Arcasiles',
        places: ['valencia'],
        does: { es: 'Hola', en: null },
        kind: { es: 'Estudio', en: 'Studio' },
        summary: { es: 'Un estudio.', en: 'A studio.' },
        links: [{ label: 'Site', href: 'https://numen.games/' }],
        logo: null,
        base: { published: true },
      },
    });
    const key = 'f'.repeat(32);
    expect(readCommunityFace(face({ logo: key }))).toMatchObject({ ok: true, face: { logo: key } });
    const all = {
      ok: false,
      problems: [
        COMMUNITY_CARD_PROBLEMS.community,
        COMMUNITY_CARD_PROBLEMS.name,
        COMMUNITY_CARD_PROBLEMS.places,
        COMMUNITY_CARD_PROBLEMS.does,
        COMMUNITY_CARD_PROBLEMS.kind,
        COMMUNITY_CARD_PROBLEMS.summary,
        COMMUNITY_CARD_PROBLEMS.links,
        COMMUNITY_CARD_PROBLEMS.logoKey,
        COMMUNITY_CARD_PROBLEMS.base,
      ],
    };
    for (const value of [undefined, null, 7, 'face', [], {}]) {
      expect(readCommunityFace(value), JSON.stringify(value)).toEqual(all);
    }
    for (const base of [null, {}, { published: 'yes' }]) {
      expect(readCommunityFace(face({ base })), JSON.stringify(base)).toEqual({
        ok: false,
        problems: [COMMUNITY_CARD_PROBLEMS.base],
      });
    }
    expect(readCommunityFace(face({ logo: 'nope' }))).toMatchObject({ ok: false });
    // The name and the cities are the face's own now: each one wrong is named alone.
    for (const [over, problem] of [
      [{ name: '' }, COMMUNITY_CARD_PROBLEMS.name],
      [{ name: 'a'.repeat(46) }, COMMUNITY_CARD_PROBLEMS.name],
      [{ places: [] }, COMMUNITY_CARD_PROBLEMS.places],
      [{ places: ['nowhere'] }, COMMUNITY_CARD_PROBLEMS.places],
    ] as const) {
      expect(readCommunityFace(face(over)), JSON.stringify(over)).toEqual({
        ok: false,
        problems: [problem],
      });
    }
  });

  it('reads a logo by its own signature: PNG, JPEG or WebP up to 200 KB, never SVG', async () => {
    for (const [type, bytes] of [
      ['image/png', PNG],
      ['image/jpeg', JPEG],
      ['image/webp', WEBP],
    ] as const) {
      const upload = await readLogoUpload(type, b64(bytes));
      expect(upload).toMatchObject({ contentType: type, size: bytes.length, data: b64(bytes) });
      expect(upload?.key).toMatch(/^[0-9a-f]{32}$/);
    }
    // The same bytes have the same key; other bytes have another.
    expect((await readLogoUpload('image/png', b64(PNG)))?.key).toBe(
      (await readLogoUpload('image/png', b64(PNG)))?.key,
    );
    expect((await readLogoUpload('image/png', b64(PNG, 20)))?.key).not.toBe(
      (await readLogoUpload('image/png', b64(PNG)))?.key,
    );
    expect(await readLogoUpload('image/png', b64(PNG, COMMUNITY_LOGO_MAX_BYTES))).toMatchObject({
      size: COMMUNITY_LOGO_MAX_BYTES,
    });
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>',
    ).toString('base64');
    for (const [type, data] of [
      ['image/svg+xml', svg],
      ['image/png', svg],
      ['image/png', b64(JPEG)],
      ['image/jpeg', b64(PNG)],
      ['image/webp', b64([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x41, 0x56, 0x49, 0x20])],
      ['image/png', b64(PNG, COMMUNITY_LOGO_MAX_BYTES + 1)],
      ['image/png', 'not base64!'],
      ['image/png', 'abc'],
      ['image/png', ''],
      ['image/png', 7],
      ['text/html', b64(PNG)],
      [undefined, b64(PNG)],
    ] as const) {
      expect(
        await readLogoUpload(type, data),
        `${String(type)} ${String(data).slice(0, 12)}`,
      ).toBeUndefined();
    }
  });
});

describe('migration 0030: the face columns and the logos', () => {
  it('refuses at the database a sentence or a key out of shape', () => {
    const { sqlite } = scene();
    const base = `INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es, summary_en,
        places, links, published, edited_by, edited_at, does_es, logo)
      VALUES ('a', 'A', 'k', 'k', 's', 's', '["madrid"]', '[]', 1, '${HOUSE}', '2026-12-04T09:30:00.000Z', ?, ?)`;
    const cases: [string | null, string | null][] = [
      ['', null],
      [' padded', null],
      ['a'.repeat(161), null],
      [null, 'short'],
      [null, 'G'.repeat(32)],
    ];
    for (const [does, logo] of cases) {
      expect(() => sqlite.prepare(base).run(does, logo), String(does)).toThrow(
        /CHECK constraint failed/,
      );
    }
    sqlite.prepare(base).run('Hola.', 'a'.repeat(32));
    expect(
      sqlite.prepare('SELECT does_es, does_en, logo FROM community_cards').get(),
    ).toMatchObject({ does_es: 'Hola.', does_en: null, logo: 'a'.repeat(32) });
  });

  it('keeps a logo only as a known picture of at most 200 KB, by community and key', () => {
    const { sqlite } = scene();
    const put = sqlite.prepare(
      `INSERT INTO community_logos (community_id, key, content_type, size_bytes, data, uploaded_by, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const ok = [
      'arcasiles',
      'a'.repeat(32),
      'image/png',
      8,
      'iVBORw0K',
      HOUSE,
      '2026-12-04T09:30:00.000Z',
    ];
    const bad: [number, unknown][] = [
      [0, 'Arcasiles'],
      [1, 'zz'],
      [2, 'image/svg+xml'],
      [3, 0],
      [3, 204801],
      [4, 'abc'],
      [5, 'nobody'],
      [6, 'yesterday'],
    ];
    for (const [at, value] of bad) {
      const values = [...ok];
      values[at] = value as string;
      expect(() => put.run(...(values as [string])), `${at}`).toThrow(/CHECK constraint failed/);
    }
    put.run(...(ok as [string]));
    expect(() => put.run(...(ok as [string]))).toThrow(/UNIQUE constraint failed/);
    expect(
      sqlite.prepare("SELECT strict FROM pragma_table_list WHERE name = 'community_logos'").get()?.[
        'strict'
      ],
    ).toBe(1);
  });
});

describe('the account desk: whoever runs a community writes its face', () => {
  it('refuses a first public face without a community owner, and writes nothing', async () => {
    const s = scene();
    const nobody = 'acc_t_' + '0'.repeat(32);
    const put = await s.desk.putCommunityLogo(
      HOUSE,
      true,
      nobody,
      'arcasiles',
      'image/png',
      b64(PNG),
    );
    expect(put.ok).toBe(true);
    const save = () => s.desk.editCommunityFace(HOUSE, true, nobody, face());
    expect(await save()).toEqual({ ok: false, problems: ['owner'] });
    expect(rows(s, 'community_cards')).toHaveLength(0);
    expect(rows(s, 'community_logos')).toHaveLength(1);

    await team(s);
    expect(cardOf(await save()).published).toBe(true);
    expect(await s.desk.communityCards()).toMatchObject({ ok: true, cards: [{ published: true }] });
    expect(rows(s, 'community_logos')).toHaveLength(0);
  });

  it('writes the face of a card already there without an owner, published or not', async () => {
    for (const published of [0, 1]) {
      const s = scene();
      s.sqlite.exec(
        `INSERT INTO community_cards (community_id, name, kind_es, kind_en, summary_es, summary_en,
           places, links, published, edited_by, edited_at)
         VALUES ('arcasiles', 'Old', 'k', 'k', 's', 's', '["madrid"]', '[]', ${published},
                 '${HOUSE}', '2026-12-01T09:30:00.000Z')`,
      );
      const saved = await s.desk.editCommunityFace(HOUSE, true, 'acc_t_' + '0'.repeat(32), face());
      expect(cardOf(saved)).toMatchObject({ name: 'Arcasiles', published: published === 1 });
    }
  });

  it('lets the owner write it, starting a first card from the base the store sends', async () => {
    const s = scene();
    const id = await team(s);
    const card = cardOf(await s.desk.editCommunityFace(PABLO, false, id, face()));
    expect(card).toMatchObject({
      communityId: 'arcasiles',
      name: 'Arcasiles',
      places: ['valencia'],
      published: true,
      does: { es: 'Hacemos mundos.', en: 'We make worlds.' },
      kind: { es: 'Estudio', en: 'Studio' },
      logo: null,
      editedBy: PABLO,
    });
    expect(rows(s, 'community_cards')).toHaveLength(1);
    expect(await s.desk.communityCards()).toMatchObject({ ok: true, cards: [{ does: card.does }] });
  });

  it('writes the name and the cities each time, and keeps the publication of the card', async () => {
    const s = scene();
    const id = await team(s);
    await s.desk.editCommunityFace(PABLO, false, id, face());
    const again = cardOf(
      await s.desk.editCommunityFace(
        PABLO,
        false,
        id,
        face({
          does: { es: 'Otra cosa.', en: null },
          links: [],
          name: 'Renamed',
          places: ['mesa', 'online'],
          base: { published: false },
        }),
      ),
    );
    expect(again).toMatchObject({
      name: 'Renamed',
      places: ['mesa', 'online'],
      published: true,
      does: { es: 'Otra cosa.', en: null },
      links: [],
    });
    expect(rows(s, 'community_cards')).toHaveLength(1);
  });

  it('refuses a plain member, a stranger and a wallet that is nobody, and writes nothing', async () => {
    const s = scene();
    const id = await team(s);
    for (const who of [MARIA, STRANGER]) {
      expect(await s.desk.editCommunityFace(who, false, id, face()), who).toMatchObject({
        ok: false,
      });
    }
    expect(
      await s.desk.editCommunityFace(PABLO, false, 'acc_t_' + '0'.repeat(32), face()),
    ).toMatchObject({
      ok: false,
    });
    expect(rows(s, 'community_cards')).toHaveLength(0);
  });

  it('lets the house write it, as it writes any card: a team behind the community is not needed', async () => {
    const s = scene();
    const id = await team(s);
    expect(await s.desk.editCommunityFace(HOUSE, true, id, face())).toMatchObject({
      ok: true,
      card: { editedBy: HOUSE },
    });
    expect(
      await s.desk.editCommunityFace(
        HOUSE,
        true,
        'acc_t_' + '0'.repeat(32),
        face({ communityId: 'b', base: { published: false } }),
      ),
    ).toMatchObject({ ok: true, card: { communityId: 'b' } });
    expect(
      await s.desk.putCommunityLogo(
        HOUSE,
        true,
        'acc_t_' + '0'.repeat(32),
        'b',
        'image/png',
        b64(PNG),
      ),
    ).toMatchObject({ ok: true });
  });

  it('answers a bad argument in words, never a throw, and writes nothing', async () => {
    const s = scene();
    const id = await team(s);
    expect(await s.desk.editCommunityFace('nobody', 'yes', 7, {})).toEqual({
      ok: false,
      problems: [
        COMMUNITY_CARD_PROBLEMS.wallet,
        ORG_PROBLEMS.house,
        COMMUNITY_CARD_PROBLEMS.account,
        COMMUNITY_CARD_PROBLEMS.community,
        COMMUNITY_CARD_PROBLEMS.name,
        COMMUNITY_CARD_PROBLEMS.places,
        COMMUNITY_CARD_PROBLEMS.does,
        COMMUNITY_CARD_PROBLEMS.kind,
        COMMUNITY_CARD_PROBLEMS.summary,
        COMMUNITY_CARD_PROBLEMS.links,
        COMMUNITY_CARD_PROBLEMS.logoKey,
        COMMUNITY_CARD_PROBLEMS.base,
      ],
    });
    expect(
      await s.desk.editCommunityFace(
        PABLO,
        false,
        id,
        face({ links: [{ label: 'x', href: 'javascript:1' }] }),
      ),
    ).toEqual({ ok: false, problems: [COMMUNITY_CARD_PROBLEMS.links] });
    expect(rows(s, 'community_cards')).toHaveLength(0);
  });

  it('keeps what the house saved whole, face included, when the house saves the card', async () => {
    const s = scene();
    const id = await team(s);
    await s.desk.editCommunityFace(PABLO, false, id, face());
    const saved = await s.desk.putCommunityCard(HOUSE, true, {
      communityId: 'arcasiles',
      name: 'Arcasiles Club',
      kind: { es: 'Club', en: 'Club' },
      summary: { es: 'Un club.', en: 'A club.' },
      places: ['madrid'],
      links: [],
      published: true,
    });
    expect(saved).toMatchObject({
      ok: true,
      card: { name: 'Arcasiles Club', does: { es: 'Hacemos mundos.', en: 'We make worlds.' } },
    });
  });
});

describe("the account desk: a community's logo", () => {
  it('keeps an upload under its key, serves it by community and key, and shows it only once a face names it', async () => {
    const s = scene();
    const id = await team(s);
    const sent = b64(PNG, 40);
    const put = await s.desk.putCommunityLogo(PABLO, false, id, 'arcasiles', 'image/png', sent);
    if (!put.ok) throw new Error(put.problems.join());
    expect(put.size).toBe(40);
    expect(await s.desk.communityLogo('arcasiles', put.key)).toEqual({
      ok: true,
      contentType: 'image/png',
      data: sent,
    });
    expect(await s.desk.communityLogo('other', put.key)).toEqual({
      ok: false,
      problems: [COMMUNITY_CARD_PROBLEMS.noLogo],
    });
    const card = cardOf(await s.desk.editCommunityFace(PABLO, false, id, face({ logo: put.key })));
    expect(card.logo).toBe(put.key);
  });

  it('refuses a face that names a logo the community never uploaded', async () => {
    const s = scene();
    const id = await team(s);
    expect(
      await s.desk.editCommunityFace(PABLO, false, id, face({ logo: 'a'.repeat(32) })),
    ).toEqual({
      ok: false,
      problems: [COMMUNITY_CARD_PROBLEMS.noLogo],
    });
    expect(rows(s, 'community_cards')).toHaveLength(0);
  });

  it('drops the other pictures when a face is saved, and the logo too when it names none', async () => {
    const s = scene();
    const id = await team(s);
    const keys: string[] = [];
    for (const pad of [10, 20]) {
      const put = await s.desk.putCommunityLogo(
        PABLO,
        false,
        id,
        'arcasiles',
        'image/png',
        b64(PNG, pad),
      );
      if (!put.ok) throw new Error('upload');
      keys.push(put.key);
    }
    await s.desk.editCommunityFace(PABLO, false, id, face({ logo: keys[1] }));
    expect(rows(s, 'community_logos').map((row) => row['key'])).toEqual([keys[1]]);
    await s.desk.editCommunityFace(PABLO, false, id, face({ logo: null }));
    expect(rows(s, 'community_logos')).toHaveLength(0);
    expect(rows(s, 'community_cards')[0]).toMatchObject({ logo: null });
  });

  it('keeps at most the three latest uploads, besides the one the card names', async () => {
    const s = scene();
    const id = await team(s);
    const first = await s.desk.putCommunityLogo(
      PABLO,
      false,
      id,
      'arcasiles',
      'image/png',
      b64(PNG, 10),
    );
    if (!first.ok) throw new Error('upload');
    await s.desk.editCommunityFace(PABLO, false, id, face({ logo: first.key }));
    const later: string[] = [];
    for (const pad of [11, 12, 13, 14]) {
      s.sqlite.exec(`UPDATE community_logos SET uploaded_at = '2026-12-04T09:00:00.000Z'`);
      const put = await s.desk.putCommunityLogo(
        PABLO,
        false,
        id,
        'arcasiles',
        'image/png',
        b64(PNG, pad),
      );
      if (!put.ok) throw new Error('upload');
      later.push(put.key);
    }
    const kept = rows(s, 'community_logos').map((row) => row['key']);
    expect(kept).toHaveLength(4);
    expect(kept).toContain(first.key);
    expect(kept).toContain(later[3]);
    // Uploading the same picture again is one row, not two.
    await s.desk.putCommunityLogo(PABLO, false, id, 'arcasiles', 'image/png', b64(PNG, 14));
    expect(rows(s, 'community_logos')).toHaveLength(4);
  });

  it('refuses an upload from a member, a stranger, or a picture that is not one', async () => {
    const s = scene();
    const id = await team(s);
    for (const who of [MARIA, STRANGER]) {
      expect(
        await s.desk.putCommunityLogo(who, false, id, 'arcasiles', 'image/png', b64(PNG)),
        who,
      ).toMatchObject({ ok: false });
    }
    expect(
      await s.desk.putCommunityLogo(PABLO, false, id, 'arcasiles', 'image/png', 'PHN2Zz4='),
    ).toEqual({
      ok: false,
      problems: [COMMUNITY_CARD_PROBLEMS.upload],
    });
    expect(await s.desk.putCommunityLogo('nobody', 7, 7, 'A', 'image/png', 1)).toEqual({
      ok: false,
      problems: [
        COMMUNITY_CARD_PROBLEMS.wallet,
        ORG_PROBLEMS.house,
        COMMUNITY_CARD_PROBLEMS.account,
        COMMUNITY_CARD_PROBLEMS.community,
        COMMUNITY_CARD_PROBLEMS.upload,
      ],
    });
    expect(rows(s, 'community_logos')).toHaveLength(0);
  });

  it('answers a logo read with a bad community or key in words', async () => {
    const { desk } = scene();
    expect(await desk.communityLogo('A', 'nope')).toEqual({
      ok: false,
      problems: [COMMUNITY_CARD_PROBLEMS.community, COMMUNITY_CARD_PROBLEMS.logoKey],
    });
    expect(await desk.communityLogo('arcasiles', 'a'.repeat(32))).toEqual({
      ok: false,
      problems: [COMMUNITY_CARD_PROBLEMS.noLogo],
    });
  });
});
