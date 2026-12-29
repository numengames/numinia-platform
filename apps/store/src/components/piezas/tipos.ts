/** What the shared list and record pieces are told. One shape for the card and its row. */
import type { Dato, IconoTipo } from '../lap/admin/baraja-datos';
import type { IconoBaraja } from '../lap/admin/baraja-iconos';

export type { Dato, IconoBaraja };
/** What a thing or a seal can be drawn with. */
export type PieceIcon = IconoTipo;

export interface PieceImage {
  readonly src: string;
  /** `cover` (default) fills the picture box; `contain` shows a logo whole. */
  readonly fit?: 'cover' | 'contain' | undefined;
  readonly ground?: 'dark' | 'light' | undefined;
}

export interface Column {
  /** Lower case, no spaces: it is also the `data-sort-<key>` attribute and the `sort` of the URL. */
  readonly key: string;
  readonly label: string;
  /** Its name while one filter alone is on, by the filter's id («Term» for «Name»). */
  readonly names?: Readonly<Record<string, string>> | undefined;
  /** Its `sort` values are numbers. */
  readonly numeric?: boolean;
  /** Its order reads A–Z / Z–A. */
  readonly alphabetical?: boolean;
  /** A name only: the list is not put in order by it. */
  readonly fixed?: boolean;
  /** A grid track; `minmax(0, 1fr)` without it. */
  readonly width?: string;
}

export interface Cell {
  readonly text: string;
  /** What the column sorts by when it is not the text (a moment, a size). */
  readonly sort?: string | number | undefined;
}

export interface RowAction {
  readonly id: string;
  readonly label: string;
  /** A link; without it a button that sends `list:action`. */
  readonly href?: string | undefined;
  /** Not ready yet: drawn, but off. */
  readonly soon?: boolean | undefined;
}

/** How far a thing has got, drawn: it takes the place of the picture and of the cell `path`. */
export interface ItemPath {
  readonly stage: number;
  readonly svg: string;
  readonly label: string;
}

export interface ListItem {
  readonly id: string;
  readonly name: string;
  /** The language of its name and text, when it is not the page's. */
  readonly lang?: string | undefined;
  readonly href?: string | undefined;
  /** What it is («Mundo»), in words, and its icon. */
  readonly kind: string;
  readonly icon: PieceIcon;
  readonly image?: PieceImage | undefined;
  readonly text?: string | undefined;
  /** At most 2 figures, over the text. */
  readonly top?: readonly Dato[] | undefined;
  /** At most 2 facts at the foot: left and right. */
  readonly bottom?: readonly Dato[] | undefined;
  /** The third fact, an icon between them (public, private, a state). */
  readonly seal?: { readonly icon: PieceIcon; readonly label: string } | undefined;
  /** «for-you», or a state in the page's own words. */
  readonly mark?: string | undefined;
  /** The row, by column key. The first column is always the name. Missing: «—». */
  readonly cells?: Readonly<Record<string, string | number | Cell | undefined>> | undefined;
  /** Ids of the filter options it answers to. */
  readonly filters?: readonly string[] | undefined;
  /** What the search reads; name, kind, text and cells without it. */
  readonly search?: string | undefined;
  readonly mine?: boolean | undefined;
  /** Only on the second side of the page's switch, never on «All». */
  readonly mineOnly?: boolean | undefined;
  readonly path?: ItemPath | undefined;
  readonly actions?: readonly RowAction[] | undefined;
}

export const NO_DATA = '—';

export function cellOf(value: string | number | Cell | undefined): Cell {
  if (value === undefined || value === '') return { text: NO_DATA };
  if (typeof value === 'object') return value.text ? value : { ...value, text: NO_DATA };
  return { text: String(value), sort: value };
}

/** The `data-*` the list engine reads from an item. */
export function engineData(item: ListItem, columns: readonly Column[]): Record<string, string> {
  const data: Record<string, string> = { 'data-id': item.id };
  const words = [item.name, item.kind, item.text ?? ''];
  columns.forEach((column, at) => {
    const given = item.cells?.[column.key];
    const cell = cellOf(at === 0 && given === undefined ? item.name : given);
    const sort = cell.sort ?? (cell.text === NO_DATA ? undefined : cell.text);
    if (sort !== undefined) data[`data-sort-${column.key}`] = String(sort);
    if (cell.text !== NO_DATA) words.push(cell.text);
  });
  if (item.filters?.length) data['data-filters'] = item.filters.join(' ');
  data['data-search-text'] = item.search ?? words.join(' ');
  if (item.mine || item.mineOnly) data['data-mine'] = '';
  if (item.mineOnly) data['data-mine-only'] = '';
  return data;
}
