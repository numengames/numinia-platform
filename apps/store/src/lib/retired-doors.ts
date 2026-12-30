/**
 * The addresses folded into another screen whose destination depends on the request: a room of a
 * community, or a page of the panel that names an organization (`?org=`). The fixed ones are in
 * lib/redirects.ts. All are temporary (302): a browser must not remember them.
 */
import type { SupportedLocale } from '@numinia/domain';
import { localeHref } from './app-nav';

/** Marks a door's answer for the middleware, which takes the mark off. */
const DOOR = 'x-numinia-door';
const HERE = 'https://numinia.invalid';

export function goTo(href: string): Response {
  return new Response(null, {
    status: 302,
    headers: { location: href, 'cache-control': 'private, no-store', [DOOR]: '1' },
  });
}

/**
 * The query asked for goes along to where a door leads (middleware.ts). What the destination
 * already says wins, and only its query changes: the path and the site stay its own.
 */
export function keepQuery(response: Response, search: string): Response {
  if (!response.headers.has(DOOR)) return response;
  response.headers.delete(DOOR);
  const href = response.headers.get('location');
  if (href === null || search === '') return response;
  const to = new URL(href, HERE);
  if (to.origin !== HERE || to.pathname.startsWith('//')) return response;
  const added = new URLSearchParams(search);
  for (const key of to.searchParams.keys()) added.delete(key);
  if (added.size > 0) {
    to.search = `${to.search}${to.search ? '&' : '?'}${added.toString()}`;
    response.headers.set('location', `${to.pathname}${to.search}${to.hash}`);
  }
  return response;
}

/** A room that is now part of another screen of the same community. */
export function roomDoor(locale: SupportedLocale, id: string | undefined, rel: string): Response {
  return goTo(localeHref(locale, `/communities/${encodeURIComponent(id ?? '')}/${rel}`));
}

/**
 * Where a page of the panel went. `community` is the one of the organization asked for; with an
 * organization and no community to show there is nowhere to go, and the page itself still answers.
 */
export function panelDoor(
  locale: SupportedLocale,
  org: string | null,
  community: string | null,
  rel: string,
  list: string,
): Response | null {
  if (community !== null) return roomDoor(locale, community, rel);
  return org === null ? goTo(localeHref(locale, list)) : null;
}
