/**
 * Server-side auth wiring for the MISSION-002 Step 0 spike (gate D14).
 *
 * Layering per thirdweb only PROVES wallet ownership (SIWE payload
 * verification, incl. smart accounts via RPC). The session itself is ours —
 * an HMAC token from @numinia/auth, so the vendor never holds our trust root.
 *
 * Fail closed: importing this module without the required env crashes loudly
 * (AuthConfigError names the missing variable). No fallbacks, no defaults.
 */

import { createThirdwebClient, defineChain } from 'thirdweb';
import { createAuth, verifyEOASignature, verifySignature } from 'thirdweb/auth';
import { z } from 'zod';
import { rankLevel, type Rank } from '@numinia/domain';
import {
  createSessionToken,
  issueSignedNonce,
  parseAuthEnv,
  verifySessionTokenWithRotation,
  verifySignedNonce,
  type SessionPayload,
  type VerifyResult,
} from '@numinia/auth';
import type { FreshDeps, SignatureCheck } from '../fresh-signature';
import { rankFromRecord } from '../census-rules';
import { runtimeEnv } from '../runtime-env';
import { rankBook, rankNameOf, signersOf } from './persons';
import { browserFixture, NONCE_TTL_MS, registry, SESSION_TTL_SECONDS } from './registry';

const envSchema = z.object({
  THIRDWEB_SECRET_KEY: z.string().min(32, 'THIRDWEB_SECRET_KEY looks truncated'),
  /** Oracle wallets (comma-separated). Absent = nobody is an Oracle. */
  ADMIN_WALLET_ADDRESSES: z.string().optional(),
  /** Rotation overlap (MISSION-027): sessions signed with the previous
      secret stay valid until their own TTL. Drop the var to end the grace. */
  AUTH_SESSION_SECRET_PREVIOUS: z.string().min(32).optional(),
});

/**
 * Config is read LAZILY: a missing secret must answer "not configured" on the
 * endpoint instead of throwing at module scope on
 * every request — which crashed the route and logged a stack per visit.
 */
let cached: {
  readonly secretKey: string;
  readonly sessionSecret: string;
  readonly previousSecret: string | undefined;
  readonly oracles: ReadonlySet<string>;
} | null = null;

export function authConfigured(): boolean {
  return loadConfig() !== null;
}

function loadConfig(): typeof cached {
  if (cached) return cached;
  try {
    // runtimeEnv, not process.env: the Cloudflare build freezes the bare
    // expression to {} — secrets only exist behind globalThis at runtime.
    const env = runtimeEnv();
    const vendor = envSchema.parse(env);
    const { sessionSecret } = parseAuthEnv(env);
    cached = {
      secretKey: vendor.THIRDWEB_SECRET_KEY,
      sessionSecret,
      previousSecret: vendor.AUTH_SESSION_SECRET_PREVIOUS,
      oracles: new Set(
        (vendor.ADMIN_WALLET_ADDRESSES ?? '')
          .split(',')
          .map((address) => address.trim().toLowerCase())
          .filter(Boolean),
      ),
    };
    return cached;
  } catch {
    return null;
  }
}

function requireConfig(): NonNullable<typeof cached> {
  const config = loadConfig();
  if (!config) throw new Error('Auth is not configured');
  return config;
}

/**
 * SIWE domain must match the host the browser shows, or wallets flag the
 * signature request as phishing. The same deploy answers on more than one
 * public host (numinia.com today, numinia.store until MISSION-030 retires
 * it), so the domain follows the request Host — but only through this
 * allowlist: an arbitrary Host header must never reach the message a wallet
 * asks a human to sign.
 */
const PRODUCTION_AUTH_DOMAINS: ReadonlySet<string> = new Set([
  'numinia.com',
  'www.numinia.com',
  'numinia.store',
  'www.numinia.store',
]);

export class AuthDomainError extends Error {
  constructor(host: string) {
    super(`Host is not a recognized auth domain: "${host}"`);
    this.name = 'AuthDomainError';
  }
}

export function resolveAuthDomain(host: string, dev: boolean = import.meta.env.DEV): string {
  if (PRODUCTION_AUTH_DOMAINS.has(host)) return host;
  if (dev && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return host;
  throw new AuthDomainError(host);
}

export const SESSION_COOKIE = 'numinia_session';

/**
 * Login nonces are signed, not remembered: on Workers the request that
 * issues one and the request that spends it may run on different isolates,
 * and an in-memory store then refused good logins at random. The nonce
 * carries its expiry under an HMAC of the session secret, so any instance
 * can check it (@numinia/auth `issueSignedNonce`).
 *
 * That check says the nonce is ours and still fresh. The login route then
 * spends it, once, in the shared registry (./registry.ts `spendLoginNonce`),
 * so a captured login message cannot be presented again.
 */

const authInstances = new Map<string, ReturnType<typeof createAuth>>();

/** The vendor layer, built on first use (never at import time), one instance
    per allowlisted domain. Throws AuthDomainError on unrecognized hosts. */
export function getAuth(host: string): ReturnType<typeof createAuth> {
  const domain = resolveAuthDomain(host);
  const existing = authInstances.get(domain);
  if (existing) return existing;
  const client = createThirdwebClient({ secretKey: requireConfig().secretKey });
  const authInstance = createAuth({
    domain,
    client,
    login: {
      payloadExpirationTimeSeconds: NONCE_TTL_MS / 1000,
      statement: 'Numinia: prove you hold this address. No transaction, no cost.',
      nonce: {
        generate: () => issueSignedNonce(requireConfig().sessionSecret, NONCE_TTL_MS, Date.now()),
        validate: (nonce) => verifySignedNonce(nonce, requireConfig().sessionSecret, Date.now()),
      },
    },
  });
  authInstances.set(domain, authInstance);
  return authInstance;
}

/**
 * Rank at session time. Oracles are configured, never self-declared: the
 * address must appear in ADMIN_WALLET_ADDRESSES (server-side env). Everyone
 * else enters as a Nomad; the ladder between them belongs to Session Zero.
 */
export function rankForAddress(address: string): Rank {
  const config = loadConfig();
  return config?.oracles.has(address.toLowerCase()) ? 'oracle' : 'nomad';
}

/** Every Oracle wallet of the env allowlist (lower case); empty when auth is not configured. */
export function oracleWallets(): string[] {
  return [...(loadConfig()?.oracles ?? [])];
}

/**
 * Full rank resolution: the allowlist Oracle wins; otherwise the
 * public census remembers what the city granted. Fail closed in privilege
 * terms — a census outage or absent record grants nothing above Nomad, and
 * a census Oracle counts only while an owner of the env allowlist stands
 * behind it (STD-003 RNK-009). A `per_` person holds the rank of a wallet that
 * is theirs now (./persons.ts); if the till cannot say which, none.
 */
export async function resolveRank(person: string): Promise<Rank> {
  if (rankForAddress(person) === 'oracle') return 'oracle';
  const { getStateStore } = await import('../state/server');
  const store = getStateStore();
  const owners = new Set(oracleWallets());
  try {
    const name = await rankNameOf(person.toLowerCase(), rankBook(owners, store));
    if (owners.has(name)) return 'oracle';
    if (!store) return 'nomad';
    const { censusPath, CensusRecordSchema } = await import('@numinia/state');
    const found = await store.read(censusPath(name), CensusRecordSchema);
    if (!found || found.record.wallet !== name) return 'nomad';
    // An Oracle of the census counts only while its appointing owner is one (RNK-009).
    return rankFromRecord(found.record, owners);
  } catch {
    return 'nomad';
  }
}

/**
 * Issues our own vendor-independent session for a person, by their number:
 * the till's `per_…`, or the address of whoever was here before. It is
 * registered in the till first; null when the till refuses (a blocked
 * account). `terms` is the legal corpus the citizen accepted at the door
 * (MIS-086): it travels inside the signed payload, so an acceptance can be
 * proven later without a database.
 */
export async function issueSession(
  person: string,
  terms: string,
  device = 'Browser',
  iat = Math.floor(Date.now() / 1000),
): Promise<string | null> {
  const { sessionSecret } = requireConfig();
  const exp = iat + SESSION_TTL_SECONDS;
  const sid = await registry().openDeviceSession(person.toLowerCase(), device, iat, exp);
  if (sid === null) return null;
  if (typeof sid !== 'string' || !/^[0-9a-f]{40}$/.test(sid)) throw new Error('Invalid session id');
  const payload: SessionPayload = {
    sub: person,
    sid,
    rank: await resolveRank(person),
    iat,
    exp,
    terms,
  };
  return createSessionToken(payload, sessionSecret);
}

/** Local checks only. No caller may use these claims to authorize access. */
async function verifyCookie(token: string): Promise<VerifyResult> {
  const config = requireConfig();
  const now = Math.floor(Date.now() / 1000);
  const result = await verifySessionTokenWithRotation(
    token,
    config.sessionSecret,
    config.previousSecret,
    () => now,
  );
  if (!result.valid) return result;
  const { iat, exp } = result.payload;
  if (iat > now || exp - iat > SESSION_TTL_SECONDS) return { valid: false, reason: 'payload' };
  return result;
}

/** Unlike access checks, logout must distinguish confirmed absence from an outage. */
export async function closeSession(token: string): Promise<'closed' | 'invalid' | 'unavailable'> {
  const result = await verifyCookie(token);
  // A cookie signed with a foreign or retired secret opens nothing here: there is no session
  // to revoke, and keeping it would only leave it in the browser.
  if (!result.valid) {
    return result.reason === 'expired' || result.reason === 'signature' ? 'closed' : 'invalid';
  }
  const { sub, sid } = result.payload;
  if (!sid) return 'closed';
  const wallet = sub.toLowerCase();
  const desk = registry();
  const live = await desk.validDeviceSession(wallet, sid);
  if (live === false) return 'closed';
  if (live !== true) return 'unavailable';
  const revoked = await desk.revokeDeviceSession(wallet, sid, 'current');
  if (revoked === true) return 'closed';
  // Another request may have closed it between the read and the delete.
  return (await desk.validDeviceSession(wallet, sid)) === false ? 'closed' : 'unavailable';
}

export async function verifySession(token: string): Promise<VerifyResult> {
  const result = await checkSession(token);
  return result === 'unavailable' ? { valid: false, reason: 'expired' } : result;
}

/** `verifySession` that tells an outage of the registry from a session that is over. */
export async function checkSession(token: string): Promise<VerifyResult | 'unavailable'> {
  const result = await verifyCookie(token);
  if (!result.valid) return result;
  const { sub, sid, exp, rank } = result.payload;
  try {
    if (!sid) return browserFixture() ? result : { valid: false, reason: 'expired' };
    // The signed rank is a ceiling. Recheck grants on every request, then
    // check revocation and expiry after the potentially slow census read.
    const current = rank === 'nomad' ? rank : await resolveRank(sub);
    const live = await registry().validDeviceSession(sub.toLowerCase(), sid);
    if (live !== true && live !== false) return 'unavailable';
    if (live && Math.floor(Date.now() / 1000) < exp) {
      if (rankLevel(current) < rankLevel(rank)) {
        return { valid: true, payload: { ...result.payload, rank: current } };
      }
      return result;
    }
  } catch {
    // Missing or unavailable registry: a signed cookie alone is never enough.
    return 'unavailable';
  }
  return { valid: false, reason: 'expired' };
}

/**
 * Whether `signature` is the wallet's own over `message` — the fresh
 * signature of ORG-008 (lib/fresh-signature.ts). An ordinary wallet's key
 * is checked here, offline; a smart account (ERC-1271, or ERC-6492 before
 * it is deployed) only on the chain its wallet named, through thirdweb's
 * RPC with our secret key — as the login's SIWE check does.
 */
export async function verifyWalletSignature(check: SignatureCheck): Promise<boolean> {
  const { message, signature, address, chainId } = check;
  if (chainId === null) return verifyEOASignature({ message, signature, address });
  return verifySignature({
    message,
    signature,
    address,
    chain: defineChain(chainId),
    client: createThirdwebClient({ secretKey: requireConfig().secretKey }),
  });
}

/** What the fresh signature needs from the Worker: the session secret, the check, whose wallets sign and the clock; null when auth is not configured. */
export function freshSignatureDeps(): FreshDeps | null {
  const config = loadConfig();
  if (!config) return null;
  return {
    secret: config.sessionSecret,
    verify: verifyWalletSignature,
    signers: signersOf,
    now: () => Date.now(),
  };
}
