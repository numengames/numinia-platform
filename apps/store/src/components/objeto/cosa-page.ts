/**
 * The page of one thing of a home, decided before it draws: same door as the community's Bazaar
 * (its own people or the house). Anyone else, and an address that names nothing, gets a 404.
 */
import type { SupportedLocale } from '@numinia/domain';
import { localeHref } from '../../lib/app-nav';
import type { Community } from '../../lib/communities';
import { inventoryOf } from '../../lib/house-data';
import { entersHome } from '../communities/home-door';
import { houseThing, type HouseThing } from './casa-cosas';

interface Asked {
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly cookies: { get(name: string): { readonly value: string } | undefined };
  readonly response: { status?: number | undefined; readonly headers: Headers };
}

export async function loadThing(
  asked: Asked,
  locale: SupportedLocale,
  community: Community,
): Promise<HouseThing | undefined> {
  // A home's own thing: never a shared copy.
  asked.response.headers.set('cache-control', 'private, no-store');
  const inside = await entersHome(asked.cookies, community);
  const home = localeHref(locale, `/communities/${community.id}/`);
  const thing = inside
    ? houseThing(inventoryOf(community.id), asked.params['cosa'] ?? '', home, locale)
    : undefined;
  // Here and not in the drawing: by then the answer's status may have left.
  if (thing === undefined) asked.response.status = 404;
  return thing;
}
