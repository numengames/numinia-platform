/**
 * GET /api/now?locale= — what is public and happening, for the list of «Ahora»: coming
 * encounters, worlds that are on, communities with something ahead and the latest change.
 * No session is read: only what a visitor already sees elsewhere.
 */
import type { APIRoute } from 'astro';
import { isSupportedLocale } from '@numinia/domain';
import { cityEncounters, communityDesk, shownTo } from '../../components/communities/catalogue';
import { loadWorldIndex } from '../../components/mundos/world-index-data';
import { NOW_LIST_UI } from '../../i18n/ahora-lista';
import { pick, ritualEndMs, ritualStartMs, whenShort, withLife } from '../../lib/communities';
import { worldHref } from '../../lib/mundos';
import { ALL_REBUILD_UPDATES, CURRENT_VERSION } from '../../lib/updates';

export const prerender = false;

const HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' };

export const GET: APIRoute = async ({ url }) => {
  const raw = url.searchParams.get('locale') ?? 'es';
  const locale = isSupportedLocale(raw) ? raw : 'es';
  const t = NOW_LIST_UI[locale];
  const prefix = locale === 'en' ? '' : `/${locale}`;
  const desk = communityDesk();
  const read = await shownTo(undefined, desk);
  if (!read.ok) return read.response;
  const now = Date.now();
  const [{ events, complete }, worlds] = await Promise.all([
    cityEncounters(desk, read.communities, true, now),
    loadWorldIndex(now),
  ]);

  const encounters = events
    .filter((ritual) => ritual.status === 'upcoming' && ritualEndMs(ritual) > now)
    .sort((a, b) => ritualStartMs(a) - ritualStartMs(b))
    .slice(0, 4)
    .map((ritual) => ({
      kind: 'encounter',
      of: ritual.id,
      id: `encounter-${ritual.id}`,
      name: pick(ritual.title, locale),
      href: `${prefix}/rituals/${ritual.id}/`,
      image: ritual.image ? { src: ritual.image.src } : undefined,
      text: t.nextText,
      cells: {
        kind: t.encounter,
        date: { text: whenShort(ritual, locale), sort: ritualStartMs(ritual) },
      },
    }));

  const open = (worlds.ok ? worlds.cards : [])
    .filter((card) => card.state === 'on')
    .map((card) => ({
      kind: 'world',
      of: card.community.id,
      id: `world-${card.id}`,
      name: card.name,
      href: card.page === false ? (card.url ?? undefined) : worldHref(locale, card.id),
      image: card.cover ? { src: card.cover } : undefined,
      text: t.onText,
      cells: { kind: t.world },
    }));

  const alive = withLife(read.communities, events)
    .slice(0, 3)
    .map((community) => ({
      kind: 'community',
      of: community.id,
      id: `community-${community.id}`,
      name: community.name,
      href: `${prefix}/communities/${community.id}/`,
      // Its logo, as in every list of communities: small, and told apart at a glance.
      image: community.logo
        ? {
            src: community.logo,
            fit: 'contain' as const,
            ground: community.logoGround ?? ('dark' as const),
          }
        : community.image && { src: community.image.src },
      text: t.aliveText,
      cells: { kind: t.community },
    }));

  const latest = ALL_REBUILD_UPDATES.find((entry) => entry.version === CURRENT_VERSION);
  const news = latest
    ? [
        {
          kind: 'news',
          of: latest.version,
          id: 'news',
          name: `v${latest.version.replace(/^v/, '')}`,
          href: `${prefix}/updates/`,
          text: t.newsText,
          cells: {
            kind: t.news,
            date: { text: latest.date.slice(0, 10), sort: Date.parse(latest.date) },
          },
        },
      ]
    : [];

  return new Response(
    JSON.stringify({
      ok: true,
      // Without the till's rows or the fleet, «nothing is happening» cannot be said.
      complete: complete && worlds.ok,
      items: [...encounters, ...open, ...alive, ...news],
    }),
    { headers: HEADERS },
  );
};
