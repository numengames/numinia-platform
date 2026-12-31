/**
 * One community's encounters of this moment, upcoming and held, made as its
 * own calendar page makes them: GET `?comunidad=<id>&locale=<locale>`. The
 * panel's «Encuentros» and the community's cover are built with the site, so
 * without this they would miss what was published from the site since. A
 * prepared community answers only to whoever runs it (the session cookie).
 */

import { isSupportedLocale } from '@numinia/domain';
import type { APIRoute } from 'astro';
import { loadCommunityCalendar } from '../../components/communities/community-calendar-load';
import { localeHref } from '../../lib/app-nav';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { gatheringsOf } from '../../lib/panel-encounters';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, url }) => {
  const asked = url.searchParams.get('locale') ?? 'en';
  const locale = isSupportedLocale(asked) ? asked : 'en';
  const loaded = await loadCommunityCalendar(
    url.searchParams.get('comunidad') ?? undefined,
    cookies.get(SESSION_COOKIE)?.value,
  );
  const body =
    loaded.status === 200
      ? gatheringsOf(loaded.community, loaded.rituals, locale, {
          ritual: (id) => localeHref(locale, `/rituals/${id}/`),
          community: (id) => localeHref(locale, `/communities/${id}/`),
        })
      : { ok: false };
  return new Response(JSON.stringify(body), {
    status: loaded.status,
    headers: { 'content-type': 'application/json', 'cache-control': loaded.cache },
  });
};
