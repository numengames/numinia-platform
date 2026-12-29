/** The section menu of a city page's head: the page itself, then the three lists. */
import type { SupportedLocale } from '@numinia/domain';
import { APP_SHELL_UI } from '../../i18n/app-shell';
import { CITY_ITEMS, localeHref } from '../../lib/app-nav';
import type { HeaderSection } from './SectionHeader.astro';

/** The sections that are lists (not «Now», the front page). */
function headSections(locale: SupportedLocale): HeaderSection[] {
  const words = APP_SHELL_UI[locale].city;
  return CITY_ITEMS.flatMap(({ id, icon, path }) =>
    icon === 'users-three' || icon === 'calendar-blank' || icon === 'planet'
      ? [{ id, name: words[id], href: localeHref(locale, path), icon }]
      : [],
  );
}

export function placeSections(
  locale: SupportedLocale,
  id: string,
  name: string,
  path: string,
): HeaderSection[] {
  return [{ id, name, href: localeHref(locale, path), icon: 'broadcast' }, ...headSections(locale)];
}
