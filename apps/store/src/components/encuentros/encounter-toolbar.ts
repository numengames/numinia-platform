import type { SupportedLocale } from '@numinia/domain';
import { COMMUNITIES_UI } from '../../i18n/communities';
import { ENCUENTROS_UI } from '../../i18n/encuentros';
import { LIST_FIGURES_UI } from '../../i18n/list-figures';
import { LIST_HEAD_UI } from '../../i18n/list-head';
import { YOU_UI } from '../../i18n/you';
import { AGENDA_PATH, localeHref } from '../../lib/app-nav';
import type { Ritual } from '../../lib/communities';

export function encounterColumns(locale: SupportedLocale) {
  const h = LIST_HEAD_UI[locale];
  return [
    { key: 'date', label: h.date, numeric: true },
    { key: 'encounter', label: h.encounter, alphabetical: true },
    { key: 'community', label: h.community },
    { key: 'mode', label: h.mode },
  ];
}

/** Both sides of the calendar use the same filter ids, figures and ordering. */
export function encounterControls(
  locale: SupportedLocale,
  rituals: readonly Ritual[],
  current: 'all' | 'mine',
) {
  const t = ENCUENTROS_UI[locale];
  const labels = COMMUNITIES_UI[locale].modes;
  const modes = (['in-person', 'online', 'mixed'] as const)
    .map((id) => ({ id, label: labels[id], n: rituals.filter((row) => row.mode === id).length }))
    .filter(({ n }) => n > 0);
  const options = modes.length > 1 ? modes : [];
  return {
    figures: [
      {
        n: rituals.length,
        label: LIST_FIGURES_UI[locale].encounters,
        ...(options.length ? { filter: '' } : {}),
      },
      ...options.map(({ n, id, label }) => ({ n, label: label.toLowerCase(), filter: id })),
    ],
    toolbar: {
      locale,
      listId: 'encuentros',
      own: {
        current,
        label: YOU_UI[locale].own.switchLabel,
        words: { all: YOU_UI[locale].own.allWorlds, mine: YOU_UI[locale].own.mineWorlds },
        all: localeHref(locale, '/calendar/'),
        mine: localeHref(locale, AGENDA_PATH),
      },
      search: {
        id: 'enc-q',
        label: t.searchLabel,
        placeholder: t.searchPlaceholder,
        selector: '.tipo, .nombre, .dato, .desc, .falta, .lugar-pie, .chip',
      },
      groups: options.length ? [{ label: LIST_HEAD_UI[locale].mode, options }] : [],
      columns: encounterColumns(locale),
      ...(current === 'all' || rituals.length
        ? { extraView: { key: 'month' as const, label: t.viewMonth } }
        : {}),
    },
  };
}
