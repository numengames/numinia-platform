/** The laboratory's library as the shared list pieces want it: studies, screens, components and templates. */
import type { SupportedLocale } from '@numinia/domain';
import { fill } from '../../i18n/communities';
import type { LabLibraryWords, LibraryKind } from '../../i18n/lab-biblioteca';
import { localeHref } from '../../lib/app-nav';
import type { LabLibrary, LabPiece, LabStudy, LibraryState } from '../../lib/lab-library';
import type { Column, ListItem, PieceIcon } from '../piezas/tipos';

/** What the address may open: `?estudio=` or `?pieza=` (a screen or a template). */
export type Opens = 'estudio' | 'pieza';

export const libraryHref = (locale: SupportedLocale, what?: Opens, id?: string): string =>
  localeHref(locale, '/lap/admin/lab/biblioteca/') +
  (what && id ? `?${what}=${encodeURIComponent(id)}` : '');

/** The one address a study's pictures and a screen's drawing come from. */
export const photoHref = (study: string, at: number): string =>
  `/api/admin/lab-library?study=${encodeURIComponent(study)}&photo=${String(at)}`;
export const pieceImage = (piece: LabPiece): string | undefined =>
  piece.image === null ? undefined : `/api/admin/lab-library?piece=${encodeURIComponent(piece.id)}`;

export const KIND_ICON = {
  study: 'book-open',
  screen: 'monitor',
  component: 'cube',
  template: 'file-text',
} as const satisfies Readonly<Record<LibraryKind, PieceIcon>>;
export const KINDS = ['study', 'screen', 'component', 'template'] as const;
export const STATES = ['in-use', 'approved', 'proposed', 'partial', 'absent'] as const;

export const dayWords = (locale: SupportedLocale, day: string, month: 'short' | 'long'): string =>
  new Intl.DateTimeFormat(locale === 'pt-br' ? 'pt-BR' : locale, {
    day: 'numeric',
    month,
    timeZone: 'UTC',
  }).format(new Date(day));

export const libraryColumns = (w: LabLibraryWords): Column[] => [
  { key: 'name', label: w.col.name, alphabetical: true, names: w.kind },
  { key: 'about', label: w.col.about, fixed: true, width: 'minmax(0, 1.6fr)' },
  { key: 'measured', label: w.col.measured, numeric: true, width: 'minmax(0, 0.6fr)' },
  { key: 'listen', label: w.col.listen, numeric: true, width: 'minmax(0, 0.6fr)' },
  { key: 'state', label: w.col.state, width: 'minmax(0, 0.6fr)' },
];

export function studyItem(study: LabStudy, locale: SupportedLocale, w: LabLibraryWords): ListItem {
  const long = study.minutes === null ? undefined : fill(w.minutes, { n: study.minutes });
  const day = study.day === null ? undefined : dayWords(locale, study.day, 'short');
  return {
    id: `study-${study.id}`,
    name: study.name,
    kind: w.kind.study,
    icon: KIND_ICON.study,
    href: libraryHref(locale, 'estudio', study.id),
    text: study.about,
    top: long ? [{ icono: 'hourglass', etiqueta: w.col.listen, valor: long }] : [],
    bottom: day ? [{ icono: 'calendar-blank', etiqueta: w.col.measured, valor: day }] : [],
    cells: {
      about: study.about,
      measured: day && study.day ? { text: day, sort: Date.parse(study.day) } : undefined,
      listen: long && study.minutes !== null ? { text: long, sort: study.minutes } : undefined,
    },
    filters: ['study'],
  };
}

interface Thing {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly kind: Exclude<LibraryKind, 'study'>;
  readonly state: LibraryState | null;
  readonly where: 'platform' | 'engine' | null;
  readonly href: string;
  readonly image?: string | undefined;
  readonly search?: string;
}

function thingItem(one: Thing, w: LabLibraryWords): ListItem {
  const where = one.where ?? (one.kind === 'template' ? 'document' : null);
  const state = one.state === null ? undefined : w.state[one.state];
  return {
    id: one.id,
    name: one.name,
    kind: w.kind[one.kind],
    icon: KIND_ICON[one.kind],
    href: one.href,
    image: one.image ? { src: one.image } : undefined,
    text: one.about,
    top: where ? [{ icono: 'map-pin', etiqueta: w.col.where, valor: w.where[where] }] : [],
    bottom: state ? [{ icono: 'lightning', etiqueta: w.col.state, valor: state }] : [],
    cells: { about: one.about, state },
    filters: [one.kind, one.where, one.state].filter(
      (id): id is NonNullable<typeof id> => id !== null,
    ),
    search: [one.name, w.kind[one.kind], one.about, state, one.search].filter(Boolean).join(' '),
  };
}

export const pieceItem = (piece: LabPiece, locale: SupportedLocale, w: LabLibraryWords): ListItem =>
  thingItem(
    { ...piece, href: libraryHref(locale, 'pieza', piece.id), image: pieceImage(piece) },
    w,
  );

/** The most recent first; what has no day keeps its place after them. */
export const byDay = (studies: readonly LabStudy[]): LabStudy[] =>
  [...studies].sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''));

export function libraryItems(
  library: LabLibrary | null,
  locale: SupportedLocale,
  w: LabLibraryWords,
): ListItem[] {
  const pieces = (kind: LabPiece['kind']): ListItem[] =>
    (library?.pieces ?? [])
      .filter((piece) => piece.kind === kind)
      .map((piece) => pieceItem(piece, locale, w));
  return [
    ...byDay(library?.studies ?? []).map((study) => studyItem(study, locale, w)),
    ...pieces('screen'),
    ...pieces('template'),
  ];
}
