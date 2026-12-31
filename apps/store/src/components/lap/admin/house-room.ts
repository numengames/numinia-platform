/**
 * Who may be in a room of the platform, decided on the server from our own signed cookie before the
 * page draws anything. Whoever may not gets the door (HouseDoor.astro) instead of the room.
 */
import type { APIContext } from 'astro';
import { hasPermission, type Permission, type Rank, type SupportedLocale } from '@numinia/domain';
import { HOUSE_ROOMS, type HouseRoom } from '../../../i18n/house-header';
import type { Asker } from '../../../lib/accounts';
import { localeHref } from '../../../lib/app-nav';
import { authConfigured, SESSION_COOKIE, verifySession } from '../../../lib/auth/server';
import { sessionAsker } from '../../../lib/auth/session-wallet';
import { placeOf } from '../../../lib/place-menu';
import type { HeaderSection } from '../../chrome/SectionHeader.astro';

export type RoomAccess =
  | { readonly at: 'in'; readonly asker: Asker; readonly rank: Rank }
  | { readonly at: 'session' | 'permission' };

export async function roomAccess(
  cookies: APIContext['cookies'],
  headers: Headers,
  permission: Permission,
): Promise<RoomAccess> {
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex');
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!authConfigured() || !token) return { at: 'session' };
  const [session, asker] = await Promise.all([verifySession(token), sessionAsker(token)]);
  if (!session.valid || asker === null) return { at: 'session' };
  const { rank } = session.payload;
  return hasPermission(rank, permission) ? { at: 'in', asker, rank } : { at: 'permission' };
}

/** The rooms the head swipes through: only those everyone who may open this one may open too. */
export function roomSections(locale: SupportedLocale, current: HouseRoom): HeaderSection[] {
  const rooms = placeOf(locale, '/lap/admin/').items.filter((item) =>
    (HOUSE_ROOMS as readonly string[]).includes(item.id),
  );
  const ranksOf = (ranks: string | undefined): string[] => (ranks ?? 'oracle').split(' ');
  const here = ranksOf(rooms.find((item) => item.id === current)?.ranks);
  return rooms
    .filter((item) => here.every((rank) => ranksOf(item.ranks).includes(rank)))
    .map((item) => ({
      id: item.id,
      name: item.label,
      href: localeHref(locale, item.path),
      icon: item.icon as HeaderSection['icon'],
    }));
}
