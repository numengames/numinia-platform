/**
 * Inline-script allowlist for the Content-Security-Policy (MIS-269).
 *
 * `script-src` used to carry 'unsafe-inline', so a script injected into any
 * page would have run. The pages do need a few inline scripts — Astro's own
 * island runtime and the small `is:inline` boot scripts — so instead of
 * allowing all inline code the policy lists the SHA-256 of each one.
 *
 * The list is taken from the FINAL build output (every `*.html` under
 * `dist/client`), never from the sources: an earlier attempt hashed the
 * sources in Node and missed what the Cloudflare bundler really emitted, so
 * one wrong hash blocked the sign-in. Hashing the bytes that ship cannot
 * miss. The build step (scripts/csp-script-hashes.mjs) writes the list into
 * `_headers` and into `csp-script-hashes.json`; the Worker reads that file
 * for the pages it answers itself (src/middleware.ts).
 *
 * Inline `<style>` blocks follow the same rule (P-24): `style-src` lists their
 * hashes through `{{INLINE_STYLE_HASHES}}`. Inline `style=""` attributes cannot
 * be hashed, so none may ship: sealHeaders fails the build on the first one.
 *
 * The list is built from the build, never from a response: hashing what a
 * request returns would bless a script an attacker managed to inject.
 */

/** Where the build leaves the list, next to the other static assets. */
export const HASHES_PATH = '/csp-script-hashes.json';

/** The placeholder that stands for the list in `_headers` and in the middleware. */
export const SCRIPT_HASH_TOKEN = '{{INLINE_SCRIPT_HASHES}}';

/** The placeholder of `style-src`: the SHA-256 of each inline `<style>` block (P-24). */
export const STYLE_HASH_TOKEN = '{{INLINE_STYLE_HASHES}}';

/** What the placeholder becomes when the list cannot be read: today's policy before MIS-269. */
const FALLBACK_SOURCE = "'unsafe-inline'";

const SOURCE_SHAPE = /^'sha256-[A-Za-z0-9+/]{43}='$/;

/**
 * A `<script ...>` start tag whose attribute values may themselves contain `>`
 * — quoted in HTML, or inside `{ ... }` in an .astro source (`{(a) => a}`).
 */
const SCRIPT = /<script\b((?:[^>"'{]|"[^"]*"|'[^']*'|\{[^{}]*\})*)>([\s\S]*?)<\/script\b[^>]*>/gi;
const IS_INLINE = /\sis:inline(?=[\s=>]|$)/;
const SRC_ATTRIBUTE = /\ssrc\s*=/i;
const TYPE_ATTRIBUTE = /\stype\s*=\s*["']?([^"'\s>]*)/i;
/** The types a browser runs; anything else (JSON, import maps, rules) is data and is not governed by script-src. */
const EXECUTABLE_TYPE = /^(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/i;

/**
 * Bodies of the executable inline scripts of a text: no `src`, a type the
 * browser runs. With `onlyIsInline` the text is an .astro source, where a
 * plain `<script>` is bundled by Vite and only `is:inline` ones ship as written.
 */
export function inlineScriptBodies(text: string, onlyIsInline = false): string[] {
  const bodies: string[] = [];
  for (const match of text.matchAll(SCRIPT)) {
    const attributes = ` ${String(match[1])}`;
    if (onlyIsInline && !IS_INLINE.test(attributes)) continue;
    if (SRC_ATTRIBUTE.test(attributes)) continue;
    const declared = TYPE_ATTRIBUTE.exec(attributes);
    const type = declared === null ? '' : String(declared[1]);
    if (type !== '' && !EXECUTABLE_TYPE.test(type)) continue;
    bodies.push(String(match[2]));
  }
  return bodies;
}

/** The CSP source for one script body: `'sha256-<base64>'` over its UTF-8 bytes. */
export async function scriptHashSource(body: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  let binary = '';
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return `'sha256-${btoa(binary)}'`;
}

/**
 * Every distinct inline-script hash source, sorted so the output is reproducible:
 * the scripts found in the built pages, plus the `is:inline` scripts written in
 * the .astro sources. The pages cannot be the only witness — a page rendered by
 * the Worker on request (the manual, say) never reaches `dist/` as a file, and
 * its own inline script would be blocked. An `is:inline` body ships verbatim
 * (the bundler does not touch it), so the source text hashes the same.
 */
export async function scriptHashSources(
  pages: Iterable<string>,
  astroSources: Iterable<string> = [],
): Promise<string[]> {
  const sources = new Set<string>();
  const bodies = [
    ...[...pages].flatMap((page) => inlineScriptBodies(page)),
    ...[...astroSources].flatMap((source) => inlineScriptBodies(source, true)),
  ];
  for (const body of bodies) sources.add(await scriptHashSource(body));
  return [...sources].sort();
}

/**
 * A `<style ...>` block. Same attribute shape as SCRIPT: values may hold `>`
 * (quoted in HTML, inside braces in an .astro source).
 */
const STYLE_BLOCK =
  /<style\b((?:[^>"'{]|"[^"]*"|'[^']*'|\{[^{}]*\})*)>([\s\S]*?)<\/style\b[^>]*>/gi;

/**
 * Bodies of the inline `<style>` blocks of a text. With `onlyIsInline` the text
 * is an .astro source, where a plain `<style>` is bundled into a stylesheet and
 * only `is:inline` ones ship as written.
 */
export function inlineStyleBodies(text: string, onlyIsInline = false): string[] {
  const bodies: string[] = [];
  for (const match of text.matchAll(STYLE_BLOCK)) {
    if (onlyIsInline && !IS_INLINE.test(` ${String(match[1])}`)) continue;
    bodies.push(String(match[2]));
  }
  return bodies;
}

/** Any start tag, attribute values (which may hold `>`) kept whole. */
const START_TAG = /<[a-zA-Z][\w-]*\b(?:[^>"']|"[^"]*"|'[^']*')*>/g;
const STYLE_ATTRIBUTE = /\sstyle\s*=/i;
const NOT_MARKUP =
  /<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script\b[^>]*>|<style\b[\s\S]*?<\/style\b[^>]*>/gi;

/**
 * The start tags of a page that carry a `style` attribute. A hash cannot cover
 * an attribute, so a page with one needs `'unsafe-inline'` in style-src; the
 * build refuses such a page instead. Scripts, style blocks and comments are
 * skipped: what they contain is text, not markup.
 */
export function inlineStyleAttributes(page: string): string[] {
  // A space, not nothing: the two sides of a removed block must not join into new markup.
  const markup = page.replace(NOT_MARKUP, ' ');
  return [...markup.matchAll(START_TAG)]
    .map((match) => match[0])
    .filter((tag) => STYLE_ATTRIBUTE.test(tag.replace(/^<[^\s>]+/, '')));
}

/** Every distinct inline-style hash source, sorted: the blocks of the built pages plus the `is:inline` ones of the .astro sources. */
export async function styleHashSources(
  pages: Iterable<string>,
  astroSources: Iterable<string> = [],
): Promise<string[]> {
  const sources = new Set<string>();
  const bodies = [
    ...[...pages].flatMap((page) => inlineStyleBodies(page)),
    ...[...astroSources].flatMap((source) => inlineStyleBodies(source, true)),
  ];
  for (const body of bodies) sources.add(await scriptHashSource(body));
  return [...sources].sort();
}

/** The style list of the file the build left: an array of hash sources (possibly empty), else null. */
export function parseStyleList(raw: unknown): string[] | null {
  if (raw === null || typeof raw !== 'object') return null;
  const styles = (raw as { styles?: unknown }).styles;
  if (!Array.isArray(styles)) return null;
  const list: unknown[] = styles;
  if (!list.every((entry) => typeof entry === 'string' && SOURCE_SHAPE.test(entry))) return null;
  return list as string[];
}

/** Reads the list the build left; anything that is not a non-empty list of hash sources is no list at all. */
export function parseHashList(raw: unknown): string[] | null {
  if (raw === null || typeof raw !== 'object') return null;
  const scripts = (raw as { scripts?: unknown }).scripts;
  if (!Array.isArray(scripts) || scripts.length === 0) return null;
  const list: unknown[] = scripts;
  if (!list.every((entry) => typeof entry === 'string' && SOURCE_SHAPE.test(entry))) return null;
  return list as string[];
}

/** The policy with the placeholder replaced by the list, or by 'unsafe-inline' when there is none. */
export function applyScriptHashes(policy: string, sources: readonly string[] | null): string {
  return policy.replaceAll(
    SCRIPT_HASH_TOKEN,
    sources === null ? FALLBACK_SOURCE : sources.join(' '),
  );
}

/**
 * Both placeholders of a policy filled. A list that could not be read leaves
 * that directive at 'unsafe-inline' (a page never goes dark for a missing file);
 * an empty style list leaves `style-src 'self'` bare.
 */
export function applyHashes(
  policy: string,
  scripts: readonly string[] | null,
  styles: readonly string[] | null,
): string {
  const withScripts = applyScriptHashes(policy, scripts);
  if (styles === null) return withScripts.replaceAll(STYLE_HASH_TOKEN, FALLBACK_SOURCE);
  return withScripts.replaceAll(
    ` ${STYLE_HASH_TOKEN}`,
    styles.length === 0 ? '' : ` ${styles.join(' ')}`,
  );
}

/** What the Worker can ask for: the assets binding's fetch. */
export interface AssetFetcher {
  fetch(request: Request): Promise<Response>;
}

/**
 * The list through the Worker's assets binding (the file is a static asset of
 * the same deploy, so it always matches the pages the Worker's twin serves).
 * Null on any failure: the caller falls back and says so; a missing file must
 * never take a page down.
 */
export async function loadInlineHashes(
  assets: AssetFetcher | undefined,
  origin: string,
): Promise<{ scripts: string[]; styles: string[] | null } | null> {
  if (assets === undefined) return null;
  try {
    const response = await assets.fetch(new Request(new URL(HASHES_PATH, origin)));
    if (!response.ok) return null;
    const raw: unknown = await response.json();
    const scripts = parseHashList(raw);
    return scripts === null ? null : { scripts, styles: parseStyleList(raw) };
  } catch {
    return null;
  }
}

/** The script list alone (what the Worker asked for before styles had one). */
export async function loadScriptHashes(
  assets: AssetFetcher | undefined,
  origin: string,
): Promise<string[] | null> {
  return (await loadInlineHashes(assets, origin))?.scripts ?? null;
}

/** Cloudflare Workers static assets: a `_headers` line may not exceed this. */
export const HEADERS_LINE_LIMIT = 2000;

/**
 * The build step's core: the `_headers` template and the built pages (plus the
 * .astro sources) in, the sealed `_headers` and the list out. It throws when
 * the result cannot be trusted, and a throw fails the build, so the deploy
 * never happens and the previous version stays live: no placeholder to seal,
 * no inline script anywhere (the scan itself is broken — the island runtime is
 * always there), or a line past what Cloudflare accepts.
 *
 * `onDemand` are pages only the server answers (a transplanted archive, every page of an
 * installed copy): their scripts and styles join the list it reads, and never `_headers`,
 * which speaks for files alone.
 */
export async function sealHeaders(
  headersText: string,
  pages: Iterable<string>,
  astroSources: Iterable<string> = [],
  onDemand: Iterable<string> = [],
): Promise<{ headers: string; sources: string[]; styles: string[] }> {
  if (!headersText.includes(SCRIPT_HASH_TOKEN)) {
    throw new Error(
      `csp-script-hashes: _headers has no ${SCRIPT_HASH_TOKEN}; the script-src of the static layer would not be sealed`,
    );
  }
  if (!headersText.includes(STYLE_HASH_TOKEN)) {
    throw new Error(
      `csp-script-hashes: _headers has no ${STYLE_HASH_TOKEN}; the style-src of the static layer would not be sealed`,
    );
  }
  const built = [...pages];
  const sources = await scriptHashSources(built, astroSources);
  if (sources.length === 0) {
    throw new Error(
      'csp-script-hashes: the built pages hold no inline script at all; the scan is broken',
    );
  }
  // A hash cannot cover an attribute: one style attribute in one page would
  // need 'unsafe-inline' back, so the build refuses it and the deploy never happens.
  const offenders = built.flatMap((page) => inlineStyleAttributes(page));
  if (offenders.length > 0) {
    throw new Error(
      `csp-script-hashes: ${offenders.length} start tag(s) of the built pages carry a style attribute, which style-src cannot allow without 'unsafe-inline'; first: ${offenders.slice(0, 3).join(' ')}`,
    );
  }
  const styles = await styleHashSources(built, astroSources);
  const headers = applyHashes(headersText, sources, styles);
  const tooLong = headers.split('\n').find((line) => line.length > HEADERS_LINE_LIMIT);
  if (tooLong !== undefined) {
    throw new Error(
      `csp-script-hashes: a _headers line is ${tooLong.length} characters (Cloudflare's limit is ${HEADERS_LINE_LIMIT}): ${sources.length} script and ${styles.length} style hashes no longer fit; move inline code to files`,
    );
  }
  const served = [...onDemand];
  const all = new Set([...sources, ...(await scriptHashSources(served))]);
  const allStyles = new Set([...styles, ...(await styleHashSources(served))]);
  return { headers, sources: [...all].sort(), styles: [...allStyles].sort() };
}
