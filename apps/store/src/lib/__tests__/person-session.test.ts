/**
 * The session carries a person, not a wallet (stories 13 and 14). A listed
 * wallet keeps exactly its rank when its holder is a `per_` number, nobody else
 * gains one, and sensitive acts take a wallet of theirs and no other.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as challenge, POST as login } from '../../pages/api/auth/login';
import { GET as standIns } from '../../pages/api/admin/community-stand-in';
import { GET as census, POST as grant } from '../../pages/api/admin/census';
import { fixtureKnows } from '../accounts-source';
import { keysOf, ownersAsPersons, rankNameOf, signersOf, typedRankName } from '../auth/persons';
import { memoryRegistry, type KeyedPerson } from '../auth/registry';
import { freshSignatureDeps, issueSession, resolveRank, verifySession } from '../auth/server';
import { archonsOf } from '../fleet-signers-source';
import { actDigest, checkFresh, issueFreshToken } from '../fresh-signature';
import { LEGAL_CORPUS_VERSION } from '../legal';
import { ranksOf } from '../member-ranks';
import { together } from '../season-progress';
import { primeRuntimeEnv, resetRuntimeEnvForTests } from '../runtime-env';
import { signLogin, testAccount, type LoginMessageFields } from './test-wallet';

const wallet = (pair: string) => `0x${pair.repeat(20)}`;
const number = (pair: string) => `per_${pair.repeat(16)}`;
const OWNER = wallet('aa');
const ARCHON = wallet('bb');
const PLAIN = wallet('cc');
const OTHER = wallet('dd');
const [ana, ben, cleo] = [number('0a'), number('0b'), number('0c')];

const files = new Map<string, { rank: string; appointedBy?: string }>();
const read = vi.fn(async (path: string) => {
  const name = path.slice('census/'.length, -'.json'.length);
  const kept = files.get(name);
  const at = '2020-01-02T03:04:05.000Z';
  return kept === undefined
    ? null
    : { sha: 's', record: { wallet: name, since: at, updatedAt: at, actor: OWNER, ...kept } };
});
const write = vi.fn(async () => 'sha');
const list = async () => [...files.keys()].map((name) => `${name}.json`);
let connected = true;
vi.mock('../state/server', () => ({
  getStateStore: () => (connected ? { read, list, write } : null),
}));

/** Who holds what: person → live wallets; `strangers` marks a wallet that is another's number. */
let holds: Record<string, readonly string[]>;
let strangers: readonly string[];
let withdrawn: readonly string[];
let desk: ReturnType<typeof memoryRegistry>;

const keyed = (name: string): KeyedPerson => {
  const holder = Object.keys(holds).find((person) => holds[person]?.includes(name));
  const person = holder ?? (withdrawn.includes(name) ? null : name);
  const wallets = person === null ? [] : (holds[person] ?? []);
  return { name, person, wallets, numbered: wallets.filter((own) => strangers.includes(own)) };
};
const personKeys = vi.fn(async (names: readonly string[]) => ({
  ok: true as const,
  people: names.map(keyed),
}));

function till(over: object = {}) {
  primeRuntimeEnv({
    AUTH_SESSION_SECRET: 's'.repeat(40),
    THIRDWEB_SECRET_KEY: 'x'.repeat(40),
    ADMIN_WALLET_ADDRESSES: OWNER,
    TILL_ACCOUNTS: { ...desk, personKeys, ...over },
  });
}

beforeEach(() => {
  files.clear();
  files.set(ARCHON, { rank: 'archon' });
  connected = true;
  holds = { [ana]: [PLAIN, OWNER], [ben]: [OTHER, ARCHON] };
  [strangers, withdrawn] = [[], []];
  vi.clearAllMocks();
  desk = memoryRegistry();
  till();
});
afterEach(() => resetRuntimeEnvForTests());

const enter = async (person: string) => {
  const token = await issueSession(person, LEGAL_CORPUS_VERSION);
  if (token === null) throw new Error('Unexpected refusal');
  return token;
};
const jar = (token: string) => ({ get: () => ({ value: token }) });

describe('signing in', () => {
  const account = testAccount();
  const address = account.address.toLowerCase();
  const url = new URL(`https://numinia.com/api/auth/login?address=${account.address}`);

  async function signIn() {
    const payload = (await (await challenge({ url } as never)).json()) as LoginMessageFields;
    const body = JSON.stringify({
      ...(await signLogin({ payload, account })),
      terms: LEGAL_CORPUS_VERSION,
    });
    const headers = { origin: url.origin, 'content-type': 'application/json' };
    const request = new Request(url, { method: 'POST', headers, body });
    const set = vi.fn<(name: string, value: string) => void>();
    const response = await login({ request, url, cookies: { set }, locals: {} } as never);
    const token = set.mock.calls[0]?.[1];
    const session = token === undefined ? null : await verifySession(token);
    return { status: response.status, sub: session?.valid ? session.payload.sub : null };
  }

  it('gives somebody new a number, the same the next time', async () => {
    const first = await signIn();
    expect(first).toEqual({ status: 200, sub: expect.stringMatching(/^per_[0-9a-f]{32}$/) });
    expect(await signIn()).toEqual(first);
  });

  it('leaves whoever the development data already knows their address', async () => {
    const seeded = '0x00000000000000000000000000000000000000a1';
    const fixture = memoryRegistry();
    expect([fixtureKnows(seeded), fixtureKnows(address)]).toEqual([true, false]);
    const answer = await fixture.signInPerson('wallet', 'secp256k1', seeded);
    expect(answer).toEqual({ ok: true, person: seeded });
    const newcomer = await fixture.signInPerson('wallet', 'secp256k1', address);
    if (!newcomer.ok) throw new Error('Unexpected refusal');
    const { person } = newcomer;
    expect(await fixture.personKeys([person, address, seeded, OTHER])).toEqual({
      ok: true,
      people: [
        { name: person, person, wallets: [address], numbered: [] },
        { name: address, person, wallets: [address], numbered: [] },
        { name: seeded, person: seeded, wallets: [seeded], numbered: [] },
        { name: OTHER, person: OTHER, wallets: [], numbered: [] },
      ],
    });
  });

  it('asks for the verified wallet and carries whoever the till names', async () => {
    const signInPerson = vi.fn(async () => ({ ok: true, person: address }));
    till({ signInPerson });
    const open = await enter(address);
    expect(await signIn()).toEqual({ status: 200, sub: address });
    expect(signInPerson).toHaveBeenCalledExactlyOnceWith('wallet', 'secp256k1', address);
    expect(await verifySession(open)).toMatchObject({ valid: true, payload: { sub: address } });
  });

  it('lets a withdrawn key in nowhere', async () => {
    till({ signInPerson: async () => ({ ok: false, problems: ['this key was withdrawn'] }) });
    expect(await signIn()).toEqual({ status: 403, sub: null });
  });

  it.each([
    ['fails', async () => Promise.reject(new Error('offline'))],
    ['is older than this operation', undefined],
    ['answers nothing', async () => undefined],
    ['answers no person', async () => ({ ok: true, person: 'per_nope' })],
  ])('lets nobody in when the till %s', async (_, signInPerson) => {
    till({ signInPerson });
    expect(await signIn()).toEqual({ status: 503, sub: null });
  });
});

describe('the rank of a person', () => {
  it('is exactly the one a live wallet of theirs has', async () => {
    expect(await resolveRank(ana)).toBe('oracle');
    expect(await resolveRank(ben)).toBe('archon');
    expect(await resolveRank(cleo)).toBe('nomad');
    connected = false;
    expect(await resolveRank(ana)).toBe('oracle');
    expect(await resolveRank(ben)).toBe('nomad');
  });

  it('is their own file before that of a wallet', async () => {
    files.set(ben, { rank: 'citizen' });
    expect(await resolveRank(ben)).toBe('citizen');
  });

  it('is not that of a wallet that is somebody else’s number, nor of one withdrawn', async () => {
    strangers = [OWNER, ARCHON];
    expect(await resolveRank(ana)).toBe('nomad');
    expect(await resolveRank(ben)).toBe('nomad');
    strangers = [];
    holds = { [ana]: [PLAIN], [ben]: [OTHER] };
    expect(await resolveRank(ana)).toBe('nomad');
    expect(await resolveRank(ben)).toBe('nomad');
  });

  it('is none when the till cannot say, or answers about somebody else', async () => {
    const [entry] = [keyed(ana)];
    for (const answer of [
      async () => Promise.reject(new Error('offline')),
      async () => undefined,
      async () => ({ ok: false, problems: [] }),
      async () => ({ ok: true, people: [] }),
      async () => ({ ok: true, people: [{ ...entry, name: ben }] }),
      async () => ({ ok: true, people: [{ ...entry, person: 'nobody' }] }),
      async () => ({ ok: true, people: [{ ...entry, wallets: ['0x1'] }] }),
      async () => ({ ok: true, people: [{ ...entry, numbered: undefined }] }),
    ]) {
      till({ personKeys: answer });
      expect(await resolveRank(ana)).toBe('nomad');
    }
  });

  it('of an address is that address’s alone, and the till is not asked', async () => {
    holds = { [PLAIN]: [PLAIN, OWNER, ARCHON] };
    expect(await resolveRank(PLAIN)).toBe('nomad');
    expect(await resolveRank(OWNER)).toBe('oracle');
    expect(personKeys).not.toHaveBeenCalled();
  });

  it('shows the same in lists, and nothing when nobody can say', async () => {
    const isOracle = (name: string) => name === OWNER;
    const census = async (name: string) => (name === ARCHON ? ('archon' as const) : null);
    const names = async (persons: readonly string[]) =>
      new Map(persons.map((person) => [person, person === ana ? OWNER : ARCHON]));
    expect(await ranksOf([ana, ben], { isOracle, census, names })).toEqual({
      [ana]: 'oracle',
      [ben]: 'archon',
    });
    const failing = async () => Promise.reject(new Error('offline'));
    expect(await ranksOf([ana, ARCHON], { isOracle, census, names: failing })).toEqual({
      [ana]: null,
      [ARCHON]: 'archon',
    });
    const silent = async () => new Map<string, string>();
    expect(await ranksOf([ana], { isOracle, census, names: silent })).toEqual({ [ana]: null });
  });
});

describe('whose a name is', () => {
  it('asks two hundred at a time', async () => {
    const names = Array.from({ length: 201 }, (_, n) => `0x${n.toString(16).padStart(40, '0')}`);
    expect((await keysOf(names)).size).toBe(201);
    expect(personKeys.mock.calls.map(([page]) => page.length)).toEqual([200, 1]);
  });

  it('takes the owners to their people, each once, and to nobody who does not rank by them', async () => {
    withdrawn = [wallet('ee')];
    const owners = new Set([PLAIN, OWNER, wallet('ee'), wallet('ff')]);
    expect(await ownersAsPersons(owners)).toEqual([ana, wallet('ff')]);
    // Linked to somebody whose number is another address, or somebody else's number: no rank there.
    holds = { [ARCHON]: [ARCHON, OWNER] };
    expect(await ownersAsPersons(new Set([OWNER]))).toEqual([]);
    holds = { [ana]: [PLAIN, OWNER] };
    strangers = [OWNER];
    expect(await ownersAsPersons(new Set([OWNER]))).toEqual([]);
  });

  it('takes an owner listed by their number, who holds no wallet, to themselves', async () => {
    holds = {};
    const book = { owners: new Set([cleo]), has: async () => true };
    expect(await rankNameOf(cleo, book)).toBe(cleo);
    expect(await ownersAsPersons(new Set([cleo]))).toEqual([cleo]);
  });

  it('judges a typed wallet by its holder, and an owner’s by itself', async () => {
    const book = { owners: new Set([OWNER]), has: async (name: string) => files.has(name) };
    withdrawn = [wallet('ee')];
    expect(await typedRankName(PLAIN, book)).toBe(OWNER);
    expect(await typedRankName(OTHER, book)).toBe(ARCHON);
    expect(await typedRankName(OWNER, book)).toBe(OWNER);
    expect(await typedRankName(wallet('ee'), book)).toBe(wallet('ee'));
    expect(await rankNameOf(cleo, book)).toBe(cleo);
  });
});

describe('a fresh signature', () => {
  const act = { action: 'x' };
  async function check(person: string, signer: string) {
    const deps = freshSignatureDeps();
    if (deps === null) throw new Error('Not configured');
    const token = await issueFreshToken(deps.secret, {
      wallet: person,
      act: await actDigest(act),
      message: 'm',
      chainId: null,
      expiresAt: Date.now() + 1000,
    });
    const verify = async ({ address }: { address: string }) => address === signer;
    return checkFresh({ ...deps, verify }, person, act, { token, signature: '0x1' });
  }

  it('of a person is that of any live wallet of theirs, and of no other', async () => {
    expect(await check(ana, PLAIN)).toBe('ok');
    expect(await check(ana, OWNER)).toBe('ok');
    expect(await check(ana, OTHER)).toBe('mismatch');
    expect(await check(cleo, PLAIN)).toBe('mismatch');
    holds = { [ana]: [OWNER] };
    expect(await check(ana, PLAIN)).toBe('mismatch');
  });

  it('of an address is its own alone', async () => {
    holds = { [PLAIN]: [PLAIN, OTHER] };
    expect(await check(PLAIN, PLAIN)).toBe('ok');
    expect(await check(PLAIN, OTHER)).toBe('mismatch');
    expect(await signersOf(PLAIN)).toEqual([PLAIN]);
    expect(personKeys).not.toHaveBeenCalled();
  });

  it('is nobody’s when the till cannot say', async () => {
    till({ personKeys: async () => Promise.reject(new Error('offline')) });
    expect(await check(ana, PLAIN)).toBe('mismatch');
  });
});

describe('the desks of the house', () => {
  const url = new URL(`https://numinia.com/api/admin/census?wallet=${OTHER}`);

  it('reads and writes the census of whoever holds the wallet', async () => {
    holds[ana] = [PLAIN, OWNER];
    const cookies = jar(await enter(ana));
    const seen = await census({ cookies, url } as never);
    expect(await seen.json()).toMatchObject({ record: { wallet: ARCHON, rank: 'archon' } });
    const request = new Request(url, {
      method: 'POST',
      headers: { origin: url.origin, 'content-type': 'application/json' },
      body: JSON.stringify({ wallet: OTHER, rank: 'citizen' }),
    });
    expect((await grant({ cookies, url, request } as never)).status).toBe(200);
    expect(write.mock.calls[0]?.slice(0, 1)).toEqual([`census/${ARCHON}.json`]);
  });

  it('moves nobody when the till cannot say who it is', async () => {
    const cookies = jar(await enter(OWNER));
    till({ personKeys: async () => Promise.reject(new Error('offline')) });
    expect((await census({ cookies, url } as never)).status).toBe(503);
    const request = new Request(url, {
      method: 'POST',
      headers: { origin: url.origin, 'content-type': 'application/json' },
      body: JSON.stringify({ wallet: OTHER, rank: 'citizen' }),
    });
    expect((await grant({ cookies, url, request } as never)).status).toBe(503);
    expect(write).not.toHaveBeenCalled();
  });

  it('lists the Oracles by number, and the asker alone when nobody can say', async () => {
    till({ rankCensus: async () => ({ ok: true, people: [] }) });
    const cookies = jar(await enter(ana));
    expect(JSON.stringify(await (await standIns({ cookies } as never)).json())).toContain(ana);
    till({ personKeys: async () => Promise.reject(new Error('offline')) });
    expect((await standIns({ cookies: jar(await enter(OWNER)) } as never)).status).toBe(200);
  });
});

describe('the list the machines trust', () => {
  const owners = new Set([OWNER]);
  const names = async () => archonsOf({ read, list } as never, 1000, owners);

  it('names the wallets of whoever holds the rank, and nobody else’s', async () => {
    files.set(cleo, { rank: 'archon' });
    holds[cleo] = [wallet('ee'), wallet('ff'), wallet('99')];
    strangers = [wallet('99')];
    expect(await names()).toEqual([ARCHON, wallet('ee'), wallet('ff')]);
  });

  it('drops a withdrawn wallet, and one whose holder has another rank of their own', async () => {
    files.set(ben, { rank: 'citizen' });
    expect(await names()).toEqual([]);
    files.delete(ben);
    holds[ben] = [OTHER];
    withdrawn = [ARCHON];
    expect(await names()).toEqual([]);
  });

  it('is not answered short when the till cannot say', async () => {
    till({ personKeys: async () => Promise.reject(new Error('offline')) });
    await expect(names()).rejects.toThrow('offline');
  });
});

it('adds up what the wallets of one person hold', () => {
  const none = { held: new Set<string>(), hasPass: false };
  expect(together([])).toEqual(none);
  expect(
    together([
      { held: new Set(['a']), hasPass: false },
      { ...none, hasPass: true },
    ]),
  ).toEqual({
    held: new Set(['a']),
    hasPass: true,
  });
});
