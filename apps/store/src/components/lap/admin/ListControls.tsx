/**
 * The bar and the head every list of the site wears, for the house's rooms
 * that are islands (the worlds room, the census): the same markup and the
 * same classes as chrome/ListBar.astro, FilterFold.astro and ListHead.astro,
 * so styles/list-bar.css draws them alike. The search box, the filter as a
 * fold, the view switch, and a column name that puts a table in order.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import { WorldGlyph } from './WorldGlyph';

/** The search box of a list's bar. */
export function SearchBox({
  id,
  label,
  placeholder,
  value,
  onChange,
  metric,
}: {
  readonly id?: string;
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly metric: string;
}) {
  return (
    <form className="busca" role="search" onSubmit={(event) => event.preventDefault()}>
      <WorldGlyph name="magnifying-glass" size={20} />
      <input
        id={id}
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        maxLength={100}
        onChange={(event) => onChange(event.target.value)}
        data-metric={metric}
      />
    </form>
  );
}

/**
 * The filter as a fold: the funnel, what it is set to and, inside, the
 * options the room hands over — each closes the fold once pressed; a press
 * anywhere else closes it too.
 */
export function FilterFold({
  label,
  chosen,
  metric,
  children,
}: {
  readonly label: string;
  /** What the filter says it is set to. */
  readonly chosen: string;
  readonly metric: string;
  readonly children: (close: () => void) => ReactNode;
}) {
  const fold = useRef<HTMLDetailsElement>(null);
  const close = (): void => {
    if (fold.current) fold.current.open = false;
  };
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
    <details className="filtro-plegado" ref={fold}>
      <summary data-metric={metric}>
        <WorldGlyph name="funnel" />
        <span className="sr-solo">{label}:</span>
        <span>{chosen}</span>
        <WorldGlyph name="caret-down" />
      </summary>
      <div className="filtro-opciones" role="group" aria-label={label}>
        {children(close)}
      </div>
    </details>
  );
}

/** A name over a group of the fold's options, when the filter has more than one. */
export function FilterGroup({ label }: { readonly label: string }) {
  return <p className="filtro-grupo">{label}</p>;
}

/** One option of the fold. */
export function FilterOption({
  label,
  pressed,
  onPick,
  metric,
  value,
}: {
  readonly label: string;
  readonly pressed: boolean;
  readonly onPick: () => void;
  readonly metric: string;
  /** What the option stands for, for a test or a stylesheet to read. */
  readonly value?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-filter-value={value}
      onClick={onPick}
      data-metric={metric}
    >
      {label}
    </button>
  );
}

export interface ViewChoice<K extends string> {
  readonly key: K;
  readonly label: string;
  readonly glyph: 'squares-four' | 'list' | 'desktop';
}

/** The view switch: a pill, a glyph and a word each. */
export function ViewSwitch<K extends string>({
  label,
  views,
  value,
  onChange,
  metric,
}: {
  readonly label: string;
  readonly views: readonly ViewChoice<K>[];
  readonly value: K;
  readonly onChange: (view: K) => void;
  readonly metric: string;
}) {
  return (
    <div className="vista" role="group" aria-label={label}>
      {views.map((view) => (
        <button
          key={view.key}
          type="button"
          aria-pressed={value === view.key}
          data-view={view.key}
          onClick={() => onChange(view.key)}
          data-metric={metric}
        >
          <WorldGlyph name={view.glyph} />
          {view.label}
        </button>
      ))}
    </div>
  );
}

/** What a table is put in order by, and which way. */
export interface Order<K extends string> {
  readonly key: K;
  readonly down: boolean;
}

/** A press on a column: that column up; a second press turns it round. */
export function pressed<K extends string>(order: Order<K> | null, key: K): Order<K> {
  return { key, down: order?.key === key && !order.down };
}

/** A column name of a table's head: a button that puts the rows in order by it. */
export function SortHead<K extends string>({
  column,
  label,
  sortBy,
  order,
  onOrder,
  metric,
}: {
  readonly column: K;
  readonly label: string;
  /** «Ordenar por {c}». */
  readonly sortBy: string;
  readonly order: Order<K> | null;
  readonly onOrder: (order: Order<K>) => void;
  readonly metric: string;
}) {
  return (
    <th
      scope="col"
      aria-sort={order?.key === column ? (order.down ? 'descending' : 'ascending') : undefined}
    >
      <button
        type="button"
        className="lista-orden"
        title={sortBy.replace('{c}', label.toLowerCase())}
        onClick={() => onOrder(pressed(order, column))}
        data-metric={metric}
      >
        {label}
      </button>
    </th>
  );
}
