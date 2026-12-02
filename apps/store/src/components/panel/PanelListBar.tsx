/**
 * The bar over a list of a community's management — the one every list of the
 * site wears (components/chrome/ListBar.astro, styles/list-bar.css), drawn here
 * for the panel's islands: the search box, one folded filter with its groups,
 * the view switch and, last, the screen's own button.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import type { ListHeadWords } from '../../i18n/list-head';
import { PeopleGlyph } from './PeopleGlyph';

export type ListLayout = 'grid' | 'list';

/** A list's sorted column and its direction; null while it keeps the order it came in. */
export interface ListSort<Key extends string> {
  readonly key: Key;
  readonly down: boolean;
}

export function PanelListBar({
  id,
  list,
  searchLabel,
  query,
  onQuery,
  narrowed = 0,
  filter,
  layout,
  onLayout,
  action,
  metric,
}: {
  /** The screen's short name: the search box's id and the bar's metrics hang from it. */
  readonly id: string;
  readonly list: ListHeadWords;
  readonly searchLabel: string;
  readonly query: string;
  readonly onQuery: (next: string) => void;
  /** How many of the filter's groups are narrowing the list: said on its button. */
  readonly narrowed?: number;
  /** The filter's options, in groups; none and the bar has no filter. */
  readonly filter?: ReactNode;
  readonly layout: ListLayout;
  readonly onLayout: (next: ListLayout) => void;
  readonly action?: ReactNode;
  readonly metric: string;
}) {
  const fold = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const away = (event: MouseEvent): void => {
      const here = fold.current;
      if (here?.open && event.target instanceof Node && !here.contains(event.target)) {
        here.open = false;
      }
    };
    document.addEventListener('click', away);
    return () => document.removeEventListener('click', away);
  }, []);

  return (
    <div className="lista-barra" data-list-bar>
      <form className="busca" role="search" onSubmit={(event) => event.preventDefault()}>
        <label className="sr-only" htmlFor={`${id}-buscar`}>
          {searchLabel}
        </label>
        <PeopleGlyph name="magnifying-glass" size={20} />
        <input
          id={`${id}-buscar`}
          type="search"
          value={query}
          placeholder={searchLabel}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onQuery(event.target.value)}
          data-metric={`${metric}-search`}
        />
      </form>
      {filter !== undefined && (
        <details className="filtro-plegado" ref={fold}>
          <summary data-metric={`${metric}-filter-open`}>
            <PeopleGlyph name="funnel" size={16} />
            <span>{narrowed === 0 ? list.filterLabel : `${list.filterLabel} · ${narrowed}`}</span>
            <PeopleGlyph name="caret-down" size={14} />
          </summary>
          <div className="filtro-opciones" role="group" aria-label={list.filterLabel}>
            {filter}
          </div>
        </details>
      )}
      <div className="vista" role="group" aria-label={list.viewLabel}>
        {(
          [
            ['grid', list.viewGrid, 'squares-four'],
            ['list', list.viewList, 'list'],
          ] as const
        ).map(([key, name, glyph]) => (
          <button
            key={key}
            type="button"
            aria-pressed={layout === key}
            data-view={key}
            onClick={() => onLayout(key)}
            data-metric={`${metric}-view`}
          >
            <PeopleGlyph name={glyph} size={16} />
            {name}
          </button>
        ))}
      </div>
      {action}
    </div>
  );
}

/** One option of the bar's filter. */
export function FilterOption({
  on,
  onPick,
  metric,
  children,
  ...data
}: {
  readonly on: boolean;
  readonly onPick: () => void;
  readonly metric: string;
  readonly children: ReactNode;
} & Readonly<Record<`data-${string}`, string>>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      data-metric={`${metric}-filter`}
      {...data}
    >
      {children}
    </button>
  );
}

/** A table's head that puts its list in order: a press sorts by the column, another turns it. */
export function SortHeads<Key extends string>({
  columns,
  sort,
  onSort,
  list,
  metric,
}: {
  readonly columns: readonly (readonly [Key, string])[];
  readonly sort: ListSort<Key> | null;
  readonly onSort: (next: ListSort<Key>) => void;
  readonly list: ListHeadWords;
  readonly metric: string;
}) {
  return (
    <>
      {columns.map(([key, name]) => (
        <th
          key={key}
          scope="col"
          aria-sort={sort?.key === key ? (sort.down ? 'descending' : 'ascending') : undefined}
        >
          <button
            type="button"
            className="lista-orden"
            title={list.sortBy.replace('{c}', name.toLowerCase())}
            onClick={() => onSort({ key, down: sort?.key === key && !sort.down })}
            data-metric={`${metric}-sort`}
          >
            {name}
          </button>
        </th>
      ))}
    </>
  );
}
