/**
 * Worker middleware (MISSION-021/025): every SSR response leaves with the
 * security walls up, every API request leaves a structured log line, and an
 * unhandled error becomes ONE honest 500 + one 'error' event instead of a
 * silent stack in the void. Static assets never reach this code.
 */

import { defineMiddleware } from 'astro:middleware';
import { applyHashes, loadInlineHashes } from './lib/csp-inline';
import type { AssetFetcher } from './lib/csp-inline';
import { doorman } from './lib/rate-limit';
import { openDoorSession } from './lib/auth/open-door';
import { privateJson, sessionCookieOptions } from './lib/auth/http';
import { SESSION_TTL_SECONDS } from './lib/auth/registry';
import { SESSION_COOKIE, verifySession } from './lib/auth/server';
import { accountsFrom } from './lib/accounts-source';
import { allowLabConnect, labOrigin } from './lib/lab';
import { allowLocalImages } from './lib/local-cover';
import { keepQuery } from './lib/retired-doors';
import { primeFromWorkerd, runtimeBinding, runtimeEnv } from './lib/runtime-env';
import { capMessage, logEvent } from './lib/telemetry';

/* MISSION-025 + security hardening (2026-10-18): the walls. Static pages get
   these via public/_headers (the assets layer serves them before the
   Worker); SSR responses get them here. The pages where a wallet signs keep
   a relaxed connect/frame set: wallet SDKs talk to vendor hosts and
   user-configured RPCs that no allowlist survives. Those are the login, the
   worlds room, where an Oracle signs each request to a fleet machine, and
   Saldo's members tab, where giving «Administrador» or «Gestionar roles» is
   signed again (STD-051 ORG-008).
   `script-src` lists the SHA-256 of each inline script instead of allowing
   all inline code (MIS-269). The list comes from the final build output
   (lib/csp-inline.ts): a first attempt hashed the sources and missed what
   the Cloudflare bundler emitted, and one wrong hash blocked the sign-in
   (2026-10-18). Here the placeholder is filled from /csp-script-hashes.json,
   the file the build leaves in the assets; if it cannot be read the policy
   falls back to 'unsafe-inline' and says so in the log, so a page never
   goes dark for a missing file.
   `connect-src` drops the open `https:` too: the client never
   fetches an external host directly — every chain/CDN binary goes through
   the same-origin `/api/media` proxy (src/lib/media-proxy.ts) precisely so
   pages never need that allowance; `blob:` stays for three.js's
   GLB-embedded-texture fetches (connect-src governs fetch, not img-src —
   learned live, v0.38.1). The relaxed CSP_SESSION keeps `https:` because a
   wallet SDK's RPC host is the user's own choice, not ours to allowlist. */
const CSP_STRICT = [
  "default-src 'self'",
  "script-src 'self' {{INLINE_SCRIPT_HASHES}}",
  "style-src 'self' {{INLINE_STYLE_HASHES}}",
  "img-src 'self' data: blob: https:",
  "media-src 'self' https:",
  "font-src 'self'",
  "connect-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');
/* `style-src` lists the SHA-256 of each inline <style> block the same way; no hash covers a style
   attribute, so the build refuses one. Two kinds of page keep inline styles, because code that is
   not ours writes them at run time: the archive's own scripts, and the wallet widget on the pages
   where a wallet signs. */
const CSP_ARCHIVE = CSP_STRICT.replace(
  "style-src 'self' {{INLINE_STYLE_HASHES}}",
  "style-src 'self' 'unsafe-inline'",
);
const CSP_SESSION =
  CSP_ARCHIVE.replace("connect-src 'self' blob:", "connect-src 'self' blob: https: wss:") +
  '; frame-src https:';

function isArchivePath(pathname: string): boolean {
  return /^\/(es\/|ja\/|ko\/|pt-br\/)?communities\/[^/]+\/archivo(\/|$)/.test(pathname);
}

function isSessionPath(pathname: string): boolean {
  // One door only: /spike/auth was retired with MIS-078 — the login lives in
  // the LAP, and a second copy of it was a second surface to keep AA. The
  // worlds room and the organization panel's people screens (Miembros and
  // Roles: giving «Administrador» asks the wallet to sign) sign with the same
  // wallet, so they get the same walls, and so does the Oracle's Laboratorio (it reads the lab's
  // host and opens its world). Saldo's old members address only
  // sends on now, and keeps the strict ones.
  return /^\/(es\/|ja\/|ko\/|pt-br\/)?(lap\/(session|admin\/(worlds|lab))|panel\/(miembros|roles))/.test(
    pathname,
  );
}

function policyFor(pathname: string): string {
  if (isSessionPath(pathname)) return CSP_SESSION;
  return isArchivePath(pathname) ? CSP_ARCHIVE : CSP_STRICT;
}

export function securityHeaders(
  pathname: string,
  contentType: string | null,
  scriptHashes: readonly string[] | null = null,
  styleHashes: readonly string[] | null = null,
): Record<string, string> {
  const headers: Record<string, string> = {
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  };
  if (contentType?.includes('text/html')) {
    headers['content-security-policy'] = applyHashes(
      policyFor(pathname),
      scriptHashes,
      styleHashes,
    );
  }
  return headers;
}

/** The build's inline-script and inline-style lists, read once per isolate (a failed read is retried, never cached). */
interface InlineHashes {
  scripts: readonly string[] | null;
  styles: readonly string[] | null;
}
let inlineHashes: InlineHashes | null = null;
let warnedNoHashes = false;
async function currentInlineHashes(origin: string): Promise<InlineHashes> {
  if (inlineHashes !== null) return inlineHashes;
  const loaded = await loadInlineHashes(
    runtimeBinding('ASSETS') as AssetFetcher | undefined,
    origin,
  );
  if (loaded === null) {
    if (!warnedNoHashes) {
      warnedNoHashes = true;
      logEvent({ level: 'warn', kind: 'csp-script-hashes-unavailable' });
    }
    return { scripts: null, styles: null };
  }
  inlineHashes = loaded;
  return loaded;
}

export const onRequest = defineMiddleware(async (context, next) => {
  // Cloudflare: vars and secrets only exist on cloudflare:workers' env —
  // the bundler freezes every process.env expression (lib/runtime-env.ts).
  await primeFromWorkerd();
  const started = Date.now();
  const { pathname } = context.url;
  const method = context.request.method;
  // MISSION-026: the doorman (lib/rate-limit.ts, its rules there too). The
  // relay's calls for an AI are counted per agent by their route instead.
  const verdict = doorman(method, pathname, context.request.headers);
  if (verdict !== null && !verdict.allowed) {
    logEvent({ level: 'warn', kind: 'throttled', path: pathname, rule: verdict.rule });
    return Response.json(
      { error: 'Too many requests — the doorman asks for a pause' },
      {
        status: 429,
        headers: { 'retry-after': String(verdict.retryAfterS), 'cache-control': 'no-store' },
      },
    );
  }
  try {
    // The platform's door (Ajustes de la plataforma): with sign-in off, on a machine that runs
    // one community, its owner enters without signing in (lib/auth/open-door.ts).
    const opened = await openDoorSession(
      pathname,
      context.cookies.get(SESSION_COOKIE)?.value,
      accountsFrom({
        binding: runtimeBinding('TILL_ACCOUNTS'),
        dataSource: process.env.DATA_SOURCE,
      }),
    ).catch(() => null);
    if (opened !== null) {
      context.cookies.set(SESSION_COOKIE, opened, {
        ...sessionCookieOptions(context.url),
        maxAge: SESSION_TTL_SECONDS,
      });
    }
    const response = keepQuery(await next(), context.url.search);
    const contentType = response.headers.get('content-type');
    const hashes: InlineHashes = contentType?.includes('text/html')
      ? await currentInlineHashes(context.url.origin)
      : { scripts: null, styles: null };
    // A page rendered for somebody signed in is theirs: no shared cache keeps it. Set here because
    // a header set from a component is lost once the page has started to be sent.
    if (
      contentType?.includes('text/html') &&
      !context.isPrerendered &&
      context.cookies.get(SESSION_COOKIE) !== undefined
    ) {
      response.headers.set('cache-control', 'private, no-store');
    }
    for (const [name, value] of Object.entries(
      securityHeaders(pathname, contentType, hashes.scripts, hashes.styles),
    )) {
      response.headers.set(name, value);
    }
    // An install with worlds on this machine draws the pictures they serve (lib/local-cover.ts).
    const policy = response.headers.get('content-security-policy');
    if (policy !== null) {
      response.headers.set('content-security-policy', allowLocalImages(policy, runtimeEnv()));
    }
    // The QA notice of a local dev server reads the lab from whichever screen is being recorded: that
    // one origin in connect-src, for an Oracle's page only (a prerendered page carries no session here).
    const walls = response.headers.get('content-security-policy');
    const lab =
      import.meta.env.DEV && ['127.0.0.1', 'localhost', '[::1]'].includes(context.url.hostname)
        ? labOrigin(runtimeEnv()['LAB_ORIGIN'])
        : null;
    if (walls !== null && lab !== null) {
      const token = opened ?? context.cookies.get(SESSION_COOKIE)?.value;
      const session = token ? await verifySession(token).catch(() => null) : null;
      if (context.isPrerendered || (session?.valid && session.payload.rank === 'oracle'))
        response.headers.set('content-security-policy', allowLabConnect(walls, lab));
    }
    if (pathname.startsWith('/api/')) {
      logEvent({
        level: 'info',
        kind: 'api',
        method: context.request.method,
        path: pathname,
        status: response.status,
        ms: Date.now() - started,
      });
    }
    return response;
  } catch (error) {
    logEvent({
      level: 'error',
      kind: 'unhandled',
      method: context.request.method,
      path: pathname,
      ms: Date.now() - started,
      message: capMessage(error instanceof Error ? error.message : String(error)),
      stack: capMessage(error instanceof Error ? (error.stack ?? '') : ''),
    });
    // §9.7 would demand cause+exit for humans; an API caller gets the honest
    // minimum and the cause lives in the log line above.
    return privateJson({ error: 'Internal error — logged' }, 500);
  }
});
