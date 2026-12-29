/**
 * «Entrar al mundo», top right of every page (YouRail.astro): the homes this
 * session may see, each with its address and how many are inside. The page is
 * built once for everyone, so it names no world: a private one reaches only
 * its community's people and the house, here, with their own cookie.
 *
 * GET `?locale=` answers `{ doors: [{ id, world, name, href, inside }] }`,
 * never kept by any cache; cards that cannot be read answer 502.
 */

import type { APIRoute } from 'astro';
import { AGORA_PLAZA, isSupportedLocale } from '@numinia/domain';
import { shownTo } from '../../components/communities/catalogue';
import { insideOf } from './_inside';
import { SESSION_COOKIE } from '../../lib/auth/server';
import { countedSedes, worldOf } from '../../lib/communities';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, url }) => {
  const asked = url.searchParams.get('locale') ?? '';
  const locale = isSupportedLocale(asked) ? asked : 'en';
  const read = await shownTo(cookies.get(SESSION_COOKIE)?.value);
  if (!read.ok) return read.response;
  const counts = await insideOf(countedSedes(read.communities));
  const commons = { href: AGORA_PLAZA.worldUrl, name: AGORA_PLAZA.name[locale] };
  const doors = read.communities.flatMap((community) => {
    const inside = counts.get(community.id);
    const world = inside && worldOf(community, commons, locale);
    return world
      ? [
          {
            id: community.id,
            world: world.worldId,
            name: world.name,
            href: world.href,
            inside: inside.people,
          },
        ]
      : [];
  });
  return Response.json({ doors }, { headers: { 'cache-control': 'private, no-store' } });
};
