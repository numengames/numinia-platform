/**
 * Login endpoint (MISSION-002 Step 0 spike).
 * GET  → SIWE login payload for an address (nonce issued server-side).
 * POST → verify the signed payload with thirdweb AND the accepted legal
 *        corpus (MIS-086); on success set our own httpOnly HMAC session
 *        cookie (rank: nomad). 401/400 on anything else.
 *
 * No session is created without a current acceptance: the UI gate can be
 * bypassed, this endpoint cannot.
 *
 * The challenge is spent once, in the till, only after both checks. The till
 * then says whose the wallet is — the person's number — and registers the
 * device session. Without the till nobody signs in.
 *
 * Once the cookie is set, the till notes that the person signed in (cut «El
 * censo», 2026-10-16: the first and the last time, nothing else) — best
 * effort, after the answer, through the Worker's waitUntil: nothing the till
 * does can slow or break a sign-in (lib/accounts-source.ts `recordSignIn`).
 */

import type { APIRoute } from 'astro';
import { isStoredPersonId } from '@numinia/domain';
import { privateJson, sameOrigin, sessionCookieOptions } from '../../../lib/auth/http';
import {
  deviceLabel,
  registry,
  REGISTRY_MISSING,
  SESSION_TTL_SECONDS,
  spendLoginNonce,
} from '../../../lib/auth/registry';
import {
  AuthDomainError,
  authConfigured,
  getAuth,
  issueSession,
  SESSION_COOKIE,
} from '../../../lib/auth/server';
import { isCurrentLegalAcceptance, LEGAL_CORPUS_VERSION } from '../../../lib/legal';
import { accountsFrom, deferFrom, recordSignIn } from '../../../lib/accounts-source';
import { runtimeBinding } from '../../../lib/runtime-env';

export const prerender = false;

/** SIWE binds to the host the browser shows; unknown hosts answer an honest 400. */
function authFor(url: URL): ReturnType<typeof getAuth> | Response {
  try {
    return getAuth(url.host);
  } catch (error) {
    if (error instanceof AuthDomainError) {
      return privateJson({ error: 'Unrecognized host' }, 400);
    }
    throw error;
  }
}

/** Without a registry no signature can end in a session: say so before asking for one. */
function registryRefusal(): Response | null {
  try {
    registry();
    return null;
  } catch {
    return privateJson({ error: REGISTRY_MISSING }, 503);
  }
}

export const GET: APIRoute = async ({ url }) => {
  if (!authConfigured()) {
    return privateJson({ error: 'Auth not configured' }, 503);
  }
  const missing = registryRefusal();
  if (missing) return missing;
  const address = url.searchParams.get('address');
  const chainId = url.searchParams.get('chainId');
  if (!address) {
    return privateJson({ error: 'address is required' }, 400);
  }
  const auth = authFor(url);
  if (auth instanceof Response) return auth;
  const payload = await auth.generatePayload(
    chainId ? { address, chainId: Number(chainId) } : { address },
  );
  return privateJson(payload);
};

export const POST: APIRoute = async ({ request, cookies, url, locals }) => {
  if (!sameOrigin(request, url)) return privateJson({ error: 'Foreign origin' }, 403);
  if (!authConfigured()) {
    return privateJson({ error: 'Auth not configured' }, 503);
  }
  const auth = authFor(url);
  if (auth instanceof Response) return auth;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return privateJson({ error: 'Invalid JSON body' }, 400);
  }
  const { payload, signature, terms } = (body ?? {}) as {
    payload?: unknown;
    signature?: unknown;
    terms?: unknown;
  };
  if (typeof payload !== 'object' || payload === null || typeof signature !== 'string') {
    return privateJson({ error: 'payload and signature are required' }, 400);
  }
  // Fail closed: a stale acceptance is no acceptance — the client must show
  // the current corpus again and send back exactly this version.
  if (!isCurrentLegalAcceptance(terms)) {
    return privateJson(
      { error: 'Legal acceptance is required', required: LEGAL_CORPUS_VERSION },
      400,
    );
  }

  const verified = await auth.verifyPayload({
    // Malformed shapes fail verification inside thirdweb; we stay fail-closed.
    payload: payload as Parameters<ReturnType<typeof getAuth>['verifyPayload']>[0]['payload'],
    signature: signature as `0x${string}`,
  });
  if (!verified.valid) {
    return privateJson({ error: 'Invalid login payload' }, 401);
  }

  const { address, nonce } = verified.payload;
  let person: string;
  try {
    const issuedAt = await spendLoginNonce(nonce);
    if (issuedAt === null) return privateJson({ error: 'Invalid login payload' }, 401);
    // The till says whose the wallet is. A withdrawn one is nobody's; no answer, nobody enters.
    const signedIn = await registry().signInPerson('wallet', 'secp256k1', address.toLowerCase());
    if (signedIn.ok === false) return privateJson({ error: 'Forbidden' }, 403);
    if (signedIn.ok !== true || !isStoredPersonId(signedIn.person)) throw new Error('No person');
    person = signedIn.person;
    const device = deviceLabel(request.headers.get('user-agent'));
    const token = await issueSession(person, LEGAL_CORPUS_VERSION, device, issuedAt);
    if (token === null) return privateJson({ error: 'Forbidden' }, 403);
    cookies.set(SESSION_COOKIE, token, {
      ...sessionCookieOptions(url),
      maxAge: issuedAt + SESSION_TTL_SECONDS - Math.floor(Date.now() / 1000),
    });
  } catch {
    return privateJson({ error: 'Session unavailable' }, 503);
  }
  recordSignIn(
    accountsFrom({ binding: runtimeBinding('TILL_ACCOUNTS'), dataSource: process.env.DATA_SOURCE }),
    person,
    deferFrom(locals),
  );
  return privateJson({ ok: true });
};
