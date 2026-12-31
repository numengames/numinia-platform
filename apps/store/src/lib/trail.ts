/**
 * The one trail (2026-12-05): place › tab › the page, drawn only on a page
 * that sits INSIDE a tab. A page that is a tab, or a place's home, draws
 * none: the left menu and the tab bar already say where you are.
 *
 * Pure: the page's view of its place in, the steps out; Trail.astro only draws it.
 */

import type { SupportedLocale } from '@numinia/domain';
import { localeHref } from './app-nav';
import type { PlaceView } from './place-menu';

export interface TrailStep {
  readonly label: string;
  readonly href: string;
}

export interface Trail {
  /** The place, linked to its home. */
  readonly place: TrailStep;
  /** The place's tab the page sits under, linked to THAT place's tab; null when the page hangs from the home. */
  readonly tab: TrailStep | null;
  /** The page itself, plain text. */
  readonly current: string;
}

/**
 * The trail of a page, or null when it has none: the page names no current
 * item (`crumb`), the view is a community's management (its address names an
 * account, not a place), or the place has no menu. `tab` replaces the tab the
 * menu lights, for a page whose tab is not a line of the menu (an asset's Bazaar).
 */
export function trailOf(
  locale: SupportedLocale,
  view: PlaceView,
  placeLabel: string,
  crumb: string | undefined,
  tab?: TrailStep,
): Trail | null {
  // A place's home is its first line; yours is your sheet, whatever opens its menu.
  const home = view.items.find((entry) => entry.id === 'sheet') ?? view.items[0];
  if (crumb === undefined || crumb === '' || view.managing || home === undefined) return null;
  const lit = view.items.find((entry) => entry.id === view.current);
  // A tab that names the page itself is the page, not a step above it.
  const step =
    tab ??
    (lit === undefined || lit === home || lit.label === crumb
      ? null
      : { label: lit.label, href: localeHref(locale, lit.path) });
  return {
    place: { label: placeLabel, href: localeHref(locale, home.path) },
    tab: step,
    current: crumb,
  };
}
