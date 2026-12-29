/**
 * What the encounters' pages hand to the shared section head (chrome/SectionHeader.astro, 2026-12-14):
 * the city's list sections, the «discover» sphere's items (the page's own real encounters) and the
 * «Crear» door. One place for «Encuentros», «Tu agenda» and a community's encounters.
 */
import type { SupportedLocale } from '@numinia/domain';
import { APP_SHELL_UI } from '../../i18n/app-shell';
import { CALENDARIO_UI } from '../../i18n/calendario';
import { CITY_ITEMS, CREATE_ENCOUNTER_PATH, localeHref } from '../../lib/app-nav';
import { pick, type Ritual } from '../../lib/communities';
import type { DiscoverItem } from '../chrome/Discover.astro';
import type { HeaderSection } from '../chrome/SectionHeader.astro';

/** The sections that are lists (not «Ahora», the front page), as the communities' head draws them. */
export function headSections(locale: SupportedLocale): HeaderSection[] {
  const shell = APP_SHELL_UI[locale];
  return CITY_ITEMS.filter((place) => place.id !== 'now').flatMap((place) =>
    place.icon === 'users-three' || place.icon === 'calendar-blank' || place.icon === 'planet'
      ? [
          {
            id: place.id,
            name:
              place.id === 'encounters'
                ? CALENDARIO_UI[locale].title
                : shell.city[place.id as 'communities' | 'worlds'],
            href: localeHref(locale, place.path),
            icon: place.icon,
          },
        ]
      : [],
  );
}

const SOON_MS = 42 * 24 * 60 * 60 * 1000;

/** The sphere: one of the coming weeks' encounters (else the first few); nothing invented. */
export function encounterOrb(
  rituals: readonly Ritual[],
  locale: SupportedLocale,
  now = Date.now(),
): DiscoverItem[] {
  const prefix = locale === 'en' ? '' : `/${locale}`;
  const soon = rituals.filter((ritual) => Date.parse(ritual.start) - now <= SOON_MS);
  return (soon.length > 0 ? soon : rituals.slice(0, 6)).map((ritual) => ({
    id: ritual.id,
    name: pick(ritual.title, locale),
    href: `${prefix}/rituals/${ritual.id}/`,
    image: ritual.image
      ? { src: ritual.image.src, alt: pick(ritual.image.alt, locale) }
      : undefined,
    seed: ritual.mode ? `${ritual.id}:${ritual.mode}` : ritual.id,
  }));
}

/** «Crear»: the form at /crear/encuentro/ asks the permissions (signed out: the door; running none: the way to claim one). */
export function encounterCreate(locale: SupportedLocale, metric: string) {
  return {
    href: localeHref(locale, CREATE_ENCOUNTER_PATH),
    label: APP_SHELL_UI[locale].create,
    metric,
  };
}
