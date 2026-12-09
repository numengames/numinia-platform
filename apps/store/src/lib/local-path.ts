/**
 * A path on this site, or nothing. For every address a script builds out of
 * text it read from the page (a data attribute, a JSON block the server
 * wrote): the value must be an absolute path of this origin — it starts with
 * a single «/», never «//» or «/\» (a protocol-relative address another
 * browser reads as a foreign host), and it holds no space or control
 * character (a tab or a line break inside «/…» is dropped by the URL parser,
 * so «/<tab>/host» would become «//host»). Anything else — «javascript:…»,
 * a full URL, a relative path, an empty string — is refused, and the caller
 * leaves the link out.
 *
 * Imported by browser scripts: no zod, no import of server code.
 */

// eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
const BLANK_OR_CONTROL = /[\u0000-\u0020\u007f]/;

/** The same string when it is a path of this origin; otherwise `null`. */
export function localPath(value: string): string | null {
  if (!value.startsWith('/')) return null;
  if (value.startsWith('//') || value.startsWith('/\\')) return null;
  if (BLANK_OR_CONTROL.test(value)) return null;
  return value;
}
