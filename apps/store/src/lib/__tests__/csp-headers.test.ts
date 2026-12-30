/**
 * The Content-Security-Policy lives in TWO places that must say the same
 * thing: `src/middleware.ts` (SSR responses) and `public/_headers` (static
 * pages, served by the assets layer before the Worker). MIS-269 closed the
 * open `connect-src https:` on the public pages; this test keeps that gain
 * and keeps the two copies from drifting apart.
 *
 * It checks the policy as written in the two files — it does not prove what
 * the browser receives (that is `curl -I` against the live site). Inline
 * scripts and inline `<style>` blocks are allowed by hash: the
 * `{{INLINE_SCRIPT_HASHES}}` and `{{INLINE_STYLE_HASHES}}` placeholders are
 * filled at build time. It RATCHETS both directives: nothing may be added to
 * them. Only the pages where a wallet signs and the archive's keep
 * `style-src 'unsafe-inline'`, because code that is not ours writes styles there.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (relative: string): string =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');

const middleware = read('../../middleware.ts');
const headersFile = read('../../../public/_headers');

/** The strict policy, read from the string literals of CSP_STRICT. */
function strictFromMiddleware(): string {
  const block = /const CSP_STRICT = \[([\s\S]*?)\]\.join\('; '\)/.exec(middleware);
  if (block === null) throw new Error('CSP_STRICT not found in middleware.ts');
  const parts = [...(block[1] ?? '').matchAll(/"([^"]*)"/g)].map((m) => m[1] ?? '');
  return parts.join('; ');
}

interface Rule {
  path: string;
  detaches: boolean;
  csp: string | null;
}

/** `_headers`: unindented line = path, indented lines = its headers. */
function parseHeaders(text: string): Rule[] {
  const rules: Rule[] = [];
  for (const raw of text.split('\n')) {
    if (raw.trim() === '' || raw.trimStart().startsWith('#')) continue;
    if (!raw.startsWith(' ')) {
      rules.push({ path: raw.trim(), detaches: false, csp: null });
      continue;
    }
    const rule = rules.at(-1);
    if (rule === undefined) throw new Error('_headers: an indented line before any path');
    const line = raw.trim();
    if (line === '! Content-Security-Policy') rule.detaches = true;
    else if (line.startsWith('Content-Security-Policy:')) {
      rule.csp = line.slice('Content-Security-Policy:'.length).trim();
    }
  }
  return rules;
}

const directives = (csp: string): Map<string, string[]> =>
  new Map(
    csp.split(';').map((d) => {
      const [name = '', ...sources] = d.trim().split(/\s+/);
      return [name, sources] as [string, string[]];
    }),
  );

const STRICT = strictFromMiddleware();
const SESSION_CONNECT = "connect-src 'self' blob: https: wss:";
const ARCHIVE = STRICT.replace(
  "style-src 'self' {{INLINE_STYLE_HASHES}}",
  "style-src 'self' 'unsafe-inline'",
);
const SESSION = ARCHIVE.replace("connect-src 'self' blob:", SESSION_CONNECT) + '; frame-src https:';
const rules = parseHeaders(headersFile);
const global = rules.find((r) => r.path === '/*');

const LOCALES = ['', '/es', '/ja', '/ko', '/pt-br'];
const SESSION_STEMS = [
  '/lap/session',
  '/lap/admin/worlds',
  '/lap/admin/lab',
  '/panel/roles',
  '/panel/miembros',
];
const EXPECTED_RELAXED = LOCALES.flatMap((l) => SESSION_STEMS.map((s) => `${l}${s}/*`));
/** The archive's own scripts write styles at run time: inline styles, and nothing else, are open. */
const ARCHIVE_PATHS = LOCALES.map((l) => `${l}/communities/:id/archivo/*`);

describe('CSP: the strict policy', () => {
  const d = directives(STRICT);

  it('keeps connect-src closed to the origin and blob: (MIS-269)', () => {
    expect(d.get('connect-src')).toEqual(["'self'", 'blob:']);
  });

  it('allows no wildcard, http: or https: source in the fetching directives', () => {
    for (const name of ['default-src', 'script-src', 'style-src', 'connect-src', 'object-src']) {
      for (const source of d.get(name) ?? []) {
        expect(['*', 'http:', 'https:', 'wss:']).not.toContain(source);
      }
    }
  });

  it("ratchets script-src and style-src: hashes, no 'unsafe-inline'", () => {
    expect(d.get('script-src')).toEqual(["'self'", '{{INLINE_SCRIPT_HASHES}}']);
    expect(d.get('style-src')).toEqual(["'self'", '{{INLINE_STYLE_HASHES}}']);
  });

  it('forbids framing, plugins and base-tag injection', () => {
    expect(d.get('frame-ancestors')).toEqual(["'none'"]);
    expect(d.get('object-src')).toEqual(["'none'"]);
    expect(d.get('base-uri')).toEqual(["'self'"]);
  });
});

describe('CSP: middleware.ts and public/_headers say the same', () => {
  it('the static default (/*) equals the SSR strict policy', () => {
    expect(global?.csp).toBe(STRICT);
  });

  it('the relaxed policy in middleware.ts is the strict one plus the wallet allowance', () => {
    expect(middleware).toContain(`"${SESSION_CONNECT}"`);
    expect(middleware).toContain("'; frame-src https:'");
  });

  it("the archive's pages open inline styles and nothing else, in both files", () => {
    const archive = rules.filter((r) => ARCHIVE_PATHS.includes(r.path));
    expect(archive.map((r) => r.path)).toEqual(ARCHIVE_PATHS);
    for (const rule of archive) {
      expect(rule.detaches, `${rule.path} must detach the global CSP`).toBe(true);
      expect(rule.csp).toBe(ARCHIVE);
    }
    expect(middleware).toContain('communities\\/[^/]+\\/archivo(\\/|$)');
  });

  it('exactly the wallet-signing pages are relaxed in _headers, each detaching the default', () => {
    const relaxed = rules.filter(
      (r) => r.csp !== null && r.path !== '/*' && !ARCHIVE_PATHS.includes(r.path),
    );
    const paths = relaxed.map((r) => r.path);
    expect(paths.sort()).toEqual([...EXPECTED_RELAXED].sort());
    for (const rule of relaxed) {
      // Without the `!`, the browser would enforce the global CSP too and the
      // strictest one wins (the worlds room broke that way on 2026-10-18).
      expect(rule.detaches, `${rule.path} must detach the global CSP`).toBe(true);
      expect(rule.csp).toBe(SESSION);
    }
  });

  it('the middleware recognises the same page stems as _headers relaxes', () => {
    expect(middleware).toContain('lap\\/(session|admin\\/(worlds|lab))|panel\\/(miembros|roles)');
  });
});
