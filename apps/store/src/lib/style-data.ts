/**
 * Style attributes of foreign markup, rewritten to `data-style`.
 *
 * The Content-Security-Policy has no 'unsafe-inline' in style-src, so a
 * `style="…"` attribute in served HTML is refused by the browser. The pages the
 * site writes itself carry no such attribute (a build step fails on one); the
 * markup it only relays — the archive's pages, written elsewhere, with Shiki's
 * colours and a few widths — does. `styleToData` turns each declaration of a
 * start tag's `style` into an entry of the tag's `data-style` JSON, which
 * scripts/data-style.ts applies through the CSSOM (`style.setProperty`), the
 * one way the policy allows. The visible result is the same; the attribute is
 * gone.
 */

const STYLE_ATTRIBUTE = /(\s)style\s*=\s*(["'])((?:(?!\2)[^])*)\2/i;
const DATA_STYLE_ATTRIBUTE = /(\s)data-style\s*=\s*(["'])((?:(?!\2)[^])*)\2/i;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

/** The entities an attribute value can hold, decoded; anything else stays as written. */
function decode(value: string): string {
  return value.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec, hex, name) => {
    if (dec !== undefined) return String.fromCodePoint(Number(dec));
    if (hex !== undefined) return String.fromCodePoint(Number.parseInt(hex, 16));
    return NAMED_ENTITIES[String(name).toLowerCase()] ?? all;
  });
}

/** A value ready for a double-quoted attribute. */
function encode(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Splits at `;` outside parentheses and quotes (`url(data:image/png;base64,…)` has one inside). */
function declarationsOf(css: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < css.length; i += 1) {
    const char = css.charAt(i);
    if (quote !== '') {
      if (char === quote && css.charAt(i - 1) !== '\\') quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(') depth += 1;
    else if (char === ')') depth = Math.max(0, depth - 1);
    else if (char === ';' && depth === 0) {
      out.push(css.slice(start, i));
      start = i + 1;
    }
  }
  out.push(css.slice(start));
  return out;
}

/** `name: value` pairs of a `style` attribute's text; a declaration without a name or a value is dropped. */
export function parseDeclarations(css: string): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const declaration of declarationsOf(css)) {
    const colon = declaration.indexOf(':');
    if (colon < 1) continue;
    const name = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (name === '' || value === '') continue;
    entries[name] = value;
  }
  return entries;
}

/** What an existing `data-style` holds, or nothing when it is not a JSON object. */
function existingEntries(raw: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(decode(raw));
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).map(([name, value]) => [name, String(value)]));
  } catch {
    return {};
  }
}

/**
 * One start tag with its `style` attribute moved to `data-style` (merged into
 * the tag's own `data-style` when it has one, the old `style` winning, as it
 * would have at the element). A tag without `style` comes back as it was.
 */
export function styleToData(tag: string): string {
  const style = STYLE_ATTRIBUTE.exec(tag);
  if (style === null) return tag;
  const entries = parseDeclarations(decode(String(style[3])));
  const without = tag.replace(STYLE_ATTRIBUTE, '');
  if (Object.keys(entries).length === 0) return without;
  const data = DATA_STYLE_ATTRIBUTE.exec(without);
  if (data === null) {
    return without.replace(/(\s*\/?>)$/, ` data-style="${encode(JSON.stringify(entries))}"$1`);
  }
  const merged = { ...existingEntries(String(data[3])), ...entries };
  return without.replace(
    DATA_STYLE_ATTRIBUTE,
    `${String(data[1])}data-style="${encode(JSON.stringify(merged))}"`,
  );
}
