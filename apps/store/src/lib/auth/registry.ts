import { runtimeBinding, runtimeEnv } from '../runtime-env';
import { logEvent } from '../telemetry';

export const SESSION_TTL_SECONDS = 60 * 60;
export const NONCE_TTL_MS = 5 * 60 * 1000;

interface Device {
  id: string;
  device: string;
  issuedAt: number;
  expiresAt: number;
}

/** Whom a name (a person's number or a wallet) belongs to, and their live wallets. */
export interface KeyedPerson {
  readonly name: string;
  /** Null when the name is a wallet its person withdrew. */
  readonly person: string | null;
  readonly wallets: readonly string[];
  /** Those of `wallets` that are somebody else's number: a rank kept there is not theirs. */
  readonly numbered: readonly string[];
}

interface TillRefusal {
  readonly ok: false;
  readonly problems: readonly string[];
}

interface Registry {
  /** The person of a key whose signature was verified, made the first time it is seen. */
  signInPerson(
    method: string,
    alg: string,
    keyId: string,
  ): Promise<{ readonly ok: true; readonly person: string } | TillRefusal>;
  personKeys(
    names: readonly string[],
  ): Promise<{ readonly ok: true; readonly people: readonly KeyedPerson[] } | TillRefusal>;
  consumeLoginNonce(digest: string, expiresAt: number): Promise<boolean>;
  openDeviceSession(
    wallet: string,
    device: string,
    issuedAt: number,
    expiresAt: number,
  ): Promise<string | null>;
  validDeviceSession(wallet: string, sid: string): Promise<boolean>;
  listDeviceSessions(wallet: string, sid: string): Promise<Array<Device & { current: boolean }>>;
  revokeDeviceSession(wallet: string, sid: string, target: string): Promise<boolean>;
  setAccountBlock(
    wallet: string,
    blocked: boolean,
    actor: string,
    reason: string,
  ): Promise<boolean>;
}

const now = () => Math.floor(Date.now() / 1000);
const randomHex = (length: number) => hex(crypto.getRandomValues(new Uint8Array(length)));
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Node development and tests only. No await between a check and its write. */
export function memoryRegistry(): Registry {
  const spent = new Map<string, number>();
  const blocked = new Set<string>();
  const sessions = new Map<string, Device & { wallet: string }>();
  const holders = new Map<string, string>();
  function prune() {
    const time = now();
    for (const [key, until] of spent) if (until <= time) spent.delete(key);
    for (const [key, row] of sessions) if (row.expiresAt <= time) sessions.delete(key);
  }
  return {
    // As the till: who is in the seed, or blocked, keeps the address; anyone else gets a number.
    async signInPerson(_method, _alg, keyId) {
      const { fixtureKnows } = await import('../accounts-source');
      const known = fixtureKnows(keyId) || blocked.has(keyId);
      const person = holders.get(keyId) ?? (known ? keyId : `per_${randomHex(16)}`);
      holders.set(keyId, person);
      return { ok: true, person };
    },
    async personKeys(names) {
      const people = names.map((name) => {
        const person = holders.get(name) ?? name;
        const wallets = [...holders].flatMap(([key, holder]) => (holder === person ? [key] : []));
        return { name, person, wallets, numbered: [] };
      });
      return { ok: true, people };
    },
    async consumeLoginNonce(digest, expiresAt) {
      prune();
      if (spent.has(digest) || expiresAt <= now()) return false;
      spent.set(digest, expiresAt);
      return true;
    },
    async openDeviceSession(wallet, device, issuedAt, expiresAt) {
      prune();
      if (blocked.has(wallet)) return null;
      const sid = randomHex(20);
      sessions.set(sid, { id: randomHex(16), wallet, device, issuedAt, expiresAt });
      return sid;
    },
    async validDeviceSession(wallet, sid) {
      prune();
      return sessions.get(sid)?.wallet === wallet;
    },
    async listDeviceSessions(wallet, sid) {
      prune();
      if (sessions.get(sid)?.wallet !== wallet) return [];
      const rows = [];
      for (const [key, { wallet: owner, ...device }] of sessions) {
        if (owner === wallet) rows.push({ ...device, current: sid === key });
      }
      return rows;
    },
    async revokeDeviceSession(wallet, sid, target) {
      prune();
      if (sessions.get(sid)?.wallet !== wallet) return false;
      if (target === 'current') return sessions.delete(sid);
      let removed = false;
      for (const [key, row] of sessions) {
        if (row.wallet !== wallet) continue;
        if (target === row.id) return sessions.delete(key);
        if (target === 'others' && key !== sid) {
          sessions.delete(key);
          removed = true;
        }
      }
      return removed;
    },
    async setAccountBlock(wallet, block) {
      if (block) {
        blocked.add(wallet);
        for (const [key, row] of sessions) if (row.wallet === wallet) sessions.delete(key);
      } else {
        blocked.delete(wallet);
      }
      return true;
    },
  };
}

function localNode(): boolean {
  const env = runtimeEnv();
  return (
    env === globalThis.process?.env &&
    env.NODE_ENV !== 'production' &&
    globalThis.process?.release?.name === 'node' &&
    !globalThis.process.versions.workerd &&
    globalThis.navigator?.userAgent !== 'Cloudflare-Workers'
  );
}

/** Playwright starts a loopback Node child and signs its own legacy test cookies. */
export function browserFixture(): boolean {
  const env = runtimeEnv();
  return (
    localNode() &&
    env.HOST === '127.0.0.1' &&
    env.DATA_SOURCE === 'fixture' &&
    /^\d+$/.test(env.TEST_WORKER_INDEX ?? '') &&
    runtimeBinding('TILL_ACCOUNTS') === undefined
  );
}

let memory: Registry | undefined;
let missingLogged = false;
export const REGISTRY_MISSING = 'Session registry unavailable';
/** A service binding always wins, even with a fixture catalogue. No isolate-local fallback. */
export function registry(): Registry {
  const binding = runtimeBinding('TILL_ACCOUNTS');
  if (binding !== undefined) return binding as Registry;
  if ((import.meta.env.DEV && localNode()) || browserFixture()) {
    return (memory ??= memoryRegistry());
  }
  if (!missingLogged) {
    missingLogged = true;
    logEvent({
      level: 'error',
      kind: 'auth_registry_missing',
      message:
        'No session registry: nobody can sign in. Bind TILL_ACCOUNTS to the till; see apps/store/README.md, «Sessions».',
    });
  }
  throw new Error(REGISTRY_MISSING);
}

/** Only after SIWE verification. The HMAC authenticates this random field, not the
 * spelling of the expiry or the signature. Keep it through the last valid ms. */
export async function spendLoginNonce(nonce: string): Promise<number | null> {
  const [, random, expiry] = nonce.split('.');
  const until = Number(expiry);
  if (!random || !Number.isSafeInteger(until) || Date.now() > until) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(random));
  const spent = await registry().consumeLoginNonce(
    hex(new Uint8Array(bytes)),
    Math.floor(until / 1000) + 1,
  );
  // The trusted challenge time bounds the signature time, even on a delayed POST.
  return spent === true && Date.now() <= until ? Math.floor((until - NONCE_TTL_MS) / 1000) : null;
}

export function deviceLabel(agent: string | null): string {
  if (!agent) return 'Browser';
  if (/Firefox|FxiOS/i.test(agent)) return 'Firefox';
  if (/Edg\//i.test(agent)) return 'Edge';
  if (/Chrome|CriOS/i.test(agent)) return 'Chrome';
  return /Safari/i.test(agent) ? 'Safari' : 'Browser';
}
