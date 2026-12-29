/**
 * An address that came as data, made safe to put in a link: only the web's own schemes, so a
 * `javascript:` or `data:` address is never followed. A same-origin one stays relative.
 */
export function safeHref(raw: string | undefined, base: string): string | null {
  if (!raw || !URL.canParse(raw, base)) return null;
  const url = new URL(raw, base);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const address =
    url.origin === new URL(base).origin ? `${url.pathname}${url.search}${url.hash}` : url.href;
  // Encoded at the door of the DOM; what was already percent-encoded is not encoded twice.
  return encodeURI(address).replace(/%25(?=[0-9a-f]{2})/gi, '%');
}
