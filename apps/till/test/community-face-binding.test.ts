/**
 * The till ties a community's face and logo to the community's own account:
 * a holder of `manage-organization` in some other team cannot write them, and a
 * team a community's file names (not the derived one) must be bound by the house first.
 */

import { describe, expect, it } from 'vitest';
import { communityAccountId } from '../src/lib/community-teams';
import { AccountDesk } from '../src/worker';
import { migratedTill } from './sqlite-d1';

const wallet = (pair: string): string => `0x${pair.repeat(20)}`;
const ALPHA_OWNER = wallet('ab');
const VICTIM_OWNER = wallet('12');
const STRANGER = wallet('ef');
const HOUSE = wallet('99');
const ctx = {} as ExecutionContext;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]).toString(
  'base64',
);

const face = (id: string, name: string): Record<string, unknown> => ({
  communityId: id,
  name,
  places: ['valencia'],
  does: { es: 'Hacemos.', en: 'We make.' },
  kind: { es: 'Estudio', en: 'Studio' },
  summary: { es: 'Un estudio.', en: 'A studio.' },
  links: [],
  logo: null,
  base: { published: true },
});

async function scene() {
  const shim = migratedTill();
  const desk = new AccountDesk(ctx, { TILL_DB: shim.db });
  const made = await desk.createTeam(ALPHA_OWNER, 'Alpha');
  if (!made.ok) throw new Error(made.problems.join());
  const alpha = made.account.id;
  expect((await desk.appointStandIn(HOUSE, true, 'victim', VICTIM_OWNER, 'Victim')).ok).toBe(true);
  const victim = await communityAccountId('victim');
  expect((await desk.editCommunityFace(HOUSE, true, victim, face('victim', 'Victim'))).ok).toBe(
    true,
  );
  const nameOf = (id: string): unknown =>
    (
      shim.sqlite.prepare('SELECT name FROM community_cards WHERE community_id = ?').get(id) as
        { name: string } | undefined
    )?.name;
  const logos = (id: string): number =>
    (
      shim.sqlite
        .prepare('SELECT count(*) AS n FROM community_logos WHERE community_id = ?')
        .get(id) as { n: number }
    ).n;
  return { desk, alpha, victim, nameOf, logos, ...shim };
}

describe('a face is written only through the community’s own account', () => {
  it('G1: the owner of another team cannot rewrite the face of a community', async () => {
    const s = await scene();
    const answer = await s.desk.editCommunityFace(
      ALPHA_OWNER,
      false,
      s.alpha,
      face('victim', 'HIJACKED'),
    );
    expect(answer.ok).toBe(false);
    expect(s.nameOf('victim')).toBe('Victim');
  });

  it('G2: nor upload its logo', async () => {
    const s = await scene();
    const answer = await s.desk.putCommunityLogo(
      ALPHA_OWNER,
      false,
      s.alpha,
      'victim',
      'image/png',
      PNG,
    );
    expect(answer.ok).toBe(false);
    expect(s.logos('victim')).toBe(0);
  });

  it('the refusal reads as a lack of membership, which the store turns into 403', async () => {
    const s = await scene();
    const answer = await s.desk.putCommunityLogo(
      ALPHA_OWNER,
      false,
      s.alpha,
      'victim',
      'image/png',
      PNG,
    );
    expect(answer).toEqual({ ok: false, problems: [expect.stringMatching(/not a member/)] });
  });

  it('control: the owner of the community’s own account still writes the face and the logo', async () => {
    const s = await scene();
    expect(
      (await s.desk.editCommunityFace(VICTIM_OWNER, false, s.victim, face('victim', 'Renamed'))).ok,
    ).toBe(true);
    expect(s.nameOf('victim')).toBe('Renamed');
    expect(
      (await s.desk.putCommunityLogo(VICTIM_OWNER, false, s.victim, 'victim', 'image/png', PNG)).ok,
    ).toBe(true);
    expect(s.logos('victim')).toBe(1);
  });

  it('control: the house writes any face and logo whatever account it names', async () => {
    const s = await scene();
    expect(
      (await s.desk.editCommunityFace(HOUSE, true, s.alpha, face('victim', 'By house'))).ok,
    ).toBe(true);
    expect(s.nameOf('victim')).toBe('By house');
    expect(
      (await s.desk.putCommunityLogo(HOUSE, true, s.alpha, 'victim', 'image/png', PNG)).ok,
    ).toBe(true);
  });

  it('a stranger with no team still gets «not a member» on their own community', async () => {
    const s = await scene();
    const answer = await s.desk.editCommunityFace(
      STRANGER,
      false,
      s.victim,
      face('victim', 'HIJACKED'),
    );
    expect(answer.ok).toBe(false);
    expect(s.nameOf('victim')).toBe('Victim');
  });
});

describe('a team that a community’s file names', () => {
  it('writes only after the house has bound it, and only for that community', async () => {
    const s = await scene();
    // Before the binding the till knows nothing of the link: refused.
    expect(
      (await s.desk.editCommunityFace(ALPHA_OWNER, false, s.alpha, face('victim', 'Early'))).ok,
    ).toBe(false);
    // The house saves once through the older account: the till records it for that community.
    expect((await s.desk.editCommunityFace(HOUSE, true, s.alpha, face('victim', 'Bound'))).ok).toBe(
      true,
    );
    expect(
      (await s.desk.editCommunityFace(ALPHA_OWNER, false, s.alpha, face('victim', 'Later'))).ok,
    ).toBe(true);
    expect(s.nameOf('victim')).toBe('Later');
    expect(
      (await s.desk.putCommunityLogo(ALPHA_OWNER, false, s.alpha, 'victim', 'image/png', PNG)).ok,
    ).toBe(true);
    // The same account is no door into another community.
    const other = { ...face('other', 'Other'), base: { published: false } };
    expect((await s.desk.editCommunityFace(HOUSE, true, s.victim, other)).ok).toBe(true);
    expect(
      (await s.desk.editCommunityFace(ALPHA_OWNER, false, s.alpha, face('other', 'HIJACKED'))).ok,
    ).toBe(false);
    expect(s.nameOf('other')).toBe('Other');
  });

  it('a community with no card yet binds nothing for a team: refused, and the house writes it', async () => {
    const s = await scene();
    expect(
      (await s.desk.editCommunityFace(ALPHA_OWNER, false, s.alpha, face('fresh', 'Fresh'))).ok,
    ).toBe(false);
    expect(
      (await s.desk.putCommunityLogo(ALPHA_OWNER, false, s.alpha, 'fresh', 'image/png', PNG)).ok,
    ).toBe(false);
    expect(s.nameOf('fresh')).toBeUndefined();
    // The house puts a logo through the older team while no card exists: nothing to bind, no error.
    expect(
      (await s.desk.putCommunityLogo(HOUSE, true, s.alpha, 'fresh', 'image/png', PNG)).ok,
    ).toBe(true);
    expect(s.nameOf('fresh')).toBeUndefined();
  });
});
