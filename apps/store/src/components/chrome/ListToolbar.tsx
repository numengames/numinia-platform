import { useEffect, useRef, useState } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import { COMMUNITIES_UI } from '../../i18n/communities';
import { LIST_TOOLBAR_UI } from '../../i18n/list-toolbar';
import type { ListHeadWords } from '../../i18n/list-head';
import { inOrder, type OrderValue } from '../../lib/list-order';
import {
  narrowList,
  readList,
  writeList,
  type ListRow,
  type ListState,
} from '../../lib/list-toolbar';
import type { ListToolbarElement } from '../../scripts/list-toolbar';
import { iconoClass, type IconoSize } from '../../lib/icono-size';
import searchIcon from '../../../../../packages/ui/src/icons/magnifying-glass.svg?raw';
import funnel from '../../../../../packages/ui/src/icons/funnel.svg?raw';
import arrows from '../../../../../packages/ui/src/icons/arrows-down-up.svg?raw';
import check from '../../../../../packages/ui/src/icons/check.svg?raw';
import grid from '../../../../../packages/ui/src/icons/squares-four.svg?raw';
import listIcon from '../../../../../packages/ui/src/icons/list.svg?raw';
import chart from '../../../../../packages/ui/src/icons/chart-bar.svg?raw';
import plus from '../../../../../packages/ui/src/icons/plus.svg?raw';
import x from '../../../../../packages/ui/src/icons/x.svg?raw';
import '../../styles/list-bar.css';
import '../../styles/list-toolbar.css';

// Only static SVG imports from the icon library are inlined; never row data.
function Icon({ svg, size = 20 }: { svg: string; size?: IconoSize }) {
  return (
    <span
      className={iconoClass(size)}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

type View = 'grid' | 'list' | 'chart';
interface Group {
  label: string;
  options: readonly { id: string; label: string }[];
}
interface Column {
  key: string;
  label: string;
  numeric?: boolean;
  alphabetical?: boolean;
  className?: string;
}
export interface ListModel extends ListState {
  view: View;
  groups: readonly Group[];
  columns: readonly Column[];
  total: number;
  result: ReturnType<typeof narrowList>;
  preview: (filters: readonly string[]) => ReturnType<typeof narrowList>;
  update: (change: Partial<ListState & { view: View }>) => void;
  charts: boolean;
}

/** Resolve the URL against the current options, including roles and homes that arrive later. */
export function useListToolbar() {
  const [params, setParams] = useState(() => new URLSearchParams());
  useEffect(() => {
    const restore = () => setParams(new URLSearchParams(location.search));
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);
  return function configure<T>({
    items,
    describe,
    groups = [],
    columns,
    charts = false,
    remote = false,
    total = items.length,
  }: {
    items: readonly T[];
    describe: (item: T, query: string) => ListRow;
    groups?: readonly Group[];
    columns: readonly (Column & { value: (item: T) => OrderValue })[];
    charts?: boolean;
    remote?: boolean;
    total?: number;
  }): ListModel & { shown: readonly T[] } {
    const available = groups.filter((group) => group.options.length);
    const ids = available.map((group) => group.options.map((option) => option.id));
    const state = readList(
      params,
      ids,
      columns.map((column) => column.key),
    );
    const requested = params.get('view');
    const view = requested === 'list' || (charts && requested === 'chart') ? requested : 'grid';
    const rows = items.map((item) => describe(item, state.query));
    // The census endpoint has already applied the query, including private lookup fields.
    const preview = (filters: readonly string[]) =>
      narrowList(rows, ids, remote ? '' : state.query, filters);
    const result = preview(state.filters);
    const kept = items.filter((_, i) => result.matches[i]);
    const column = columns.find((c) => c.key === state.sort.replace(/^-/, ''));
    return {
      ...state,
      view,
      charts,
      groups: available,
      columns,
      total,
      result,
      preview,
      shown: column ? inOrder(kept, column.value, state.sort.startsWith('-')) : kept,
      update(change) {
        const url = new URL(location.href);
        writeList(url.searchParams, { ...state, ...change });
        const layout = change.view ?? view;
        if (layout === 'grid') url.searchParams.delete('view');
        else url.searchParams.set('view', layout);
        setParams(url.searchParams);
        try {
          history.replaceState(history.state, '', url);
        } catch {
          /* The browser may rate-limit history writes. */
        }
      },
    };
  };
}

export function SortHeads({
  model,
  list,
  metric,
}: {
  model: ListModel;
  list: ListHeadWords;
  metric: string;
}) {
  return (
    <>
      {model.columns.map(({ key, label, className }) => (
        <th
          key={key}
          scope="col"
          className={className}
          aria-sort={
            model.sort === key ? 'ascending' : model.sort === `-${key}` ? 'descending' : undefined
          }
        >
          <button
            type="button"
            className="lista-orden"
            data-sort={key}
            data-rail-tip={list.sortBy.replace('{c}', label.toLowerCase())}
            onClick={() => model.update({ sort: model.sort === key ? `-${key}` : key })}
            data-metric={`${metric}-sort`}
          >
            {label}
          </button>
        </th>
      ))}
    </>
  );
}

interface Action {
  label: string;
  metric: string;
  run: () => void;
  disabled?: boolean;
}
interface Props {
  model: ListModel;
  locale: SupportedLocale;
  list: ListHeadWords;
  listId: string;
  metric: string;
  search: { id: string; label: string; placeholder?: string; maxLength?: number };
  create?: { label: string; allowed: boolean; actions: readonly Action[] };
  figures?: { label: string; entries: readonly (readonly [string, number, string])[] };
  shown?: number;
}

function toggle(ids: readonly string[], id: string) {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

/** React owns the rows; this is the island counterpart of ListToolbar.astro. */
export function ListToolbar({
  model,
  locale,
  list,
  listId,
  metric,
  search,
  create,
  figures,
  shown,
}: Props) {
  const t = LIST_TOOLBAR_UI[locale];
  const views = COMMUNITIES_UI[locale];
  const { query, filters, sort, view, groups, columns, update, result } = model;
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const filter = useRef<HTMLButtonElement>(null);
  const [phone, setPhone] = useState(false);
  const [menu, setMenu] = useState<'order' | 'create' | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState<readonly string[] | null>(null);
  const selected = draft ?? filters;
  const preview = draft ? model.preview(draft) : result;
  const choose = (ids: readonly string[]) => (draft ? setDraft(ids) : update({ filters: ids }));
  const suffix = result.active ? ` · ${result.active}` : '';
  const orders = columns.flatMap(({ key, label, numeric, alphabetical }) =>
    [false, true].map((down) => {
      const arrow = alphabetical ? (down ? 'Z–A' : 'A–Z') : down ? '↓' : '↑';
      const text = `${label} ${arrow}`;
      return {
        key: down ? `-${key}` : key,
        numeric,
        text,
        short: alphabetical ? arrow : text,
        label: `${text}: ${down ? t.down : t.up}`,
      };
    }),
  );
  const short = orders.find((order) => order.key === sort)?.short ?? t.original;
  const layouts = [
    ['grid', views.viewGrid, grid],
    ['list', views.viewList, listIcon],
    ...(model.charts ? [['chart', list.charts, chart] as const] : []),
  ] as const;
  const applied = useRef(model);
  useEffect(() => {
    applied.current = model;
  }, [model]);
  useEffect(() => {
    const element = root.current as ListToolbarElement | null;
    const input = box.current;
    if (!element || !input) return;
    element.listToolbar = {
      setQuery(text) {
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
      get query() {
        return input.value;
      },
      get filters() {
        return [...applied.current.filters];
      },
      sortBy(key) {
        const current = applied.current;
        if (!key || current.columns.some((column) => column.key === key))
          current.update({ sort: key && current.sort === key ? `-${key}` : key });
      },
    };
  }, []);
  useEffect(() => {
    const media = matchMedia('(max-width: 767px)');
    const fit = () => {
      setPhone(media.matches);
      dialog.current?.close();
    };
    fit();
    media.addEventListener('change', fit);
    return () => media.removeEventListener('change', fit);
  }, []);
  useEffect(() => {
    const trigger = root.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]');
    if (!trigger) return;
    const popup = trigger.nextElementSibling;
    if (menu && popup instanceof HTMLElement) {
      const rect = trigger.getBoundingClientRect();
      popup.toggleAttribute(
        'data-above',
        rect.top > popup.offsetHeight + 64 && rect.bottom + popup.offsetHeight > innerHeight - 80,
      );
    }
    function close() {
      setMenu(null);
      dialog.current?.close();
    }
    function away(event: MouseEvent) {
      if (event.target instanceof Node && !trigger?.parentElement?.contains(event.target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        close();
        trigger?.focus();
      }
    }
    document.addEventListener('click', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('click', away);
      document.removeEventListener('keydown', escape);
    };
  }, [menu, filterOpen]);
  function toggleMenu(next: 'create' | 'order') {
    dialog.current?.close();
    setFilterOpen(false);
    setMenu(menu === next ? null : next);
  }
  function openFilters() {
    setMenu(null);
    if (dialog.current?.open) {
      dialog.current.close();
      return;
    }
    setFilterOpen(true);
    if (phone) {
      setDraft(filters);
      dialog.current?.showModal();
    } else dialog.current?.show();
  }
  const single = create?.actions.length === 1 ? create.actions[0] : undefined;
  return (
    <>
      {figures && figures.entries.some(([, n]) => n > 0) && (
        <ul
          className="cifras"
          aria-label={figures.label}
          data-list-figures
          data-figures-for={listId}
        >
          {figures.entries
            .filter(([, n]) => n > 0)
            .map(([id, n, label]) => (
              <li key={id}>
                <button
                  type="button"
                  data-figure-filter={id}
                  aria-pressed={id ? filters.includes(id) : !filters.length}
                  disabled={result.counts.get(id) === 0 && !filters.includes(id)}
                  onClick={() => update({ filters: id ? toggle(filters, id) : [] })}
                  data-metric={`${metric}-figure`}
                >
                  <b>{n}</b>
                  <span>{label}</span>
                </button>
              </li>
            ))}
        </ul>
      )}
      <div
        ref={root}
        className="list-toolbar"
        data-list-toolbar={listId}
        data-search-in="[data-search-text]"
      >
        <div className="lista-barra">
          <div className="lt-search" role="search">
            <Icon svg={searchIcon} />
            <input
              ref={box}
              id={search.id}
              type="search"
              name="q"
              placeholder={phone ? views.search : (search.placeholder ?? search.label)}
              aria-label={search.label}
              autoComplete="off"
              spellCheck={false}
              maxLength={search.maxLength}
              value={query}
              onInput={(event) => update({ query: event.currentTarget.value })}
              data-metric={`${metric}-search`}
            />
          </div>
          <div className="lt-tools">
            {groups.length > 0 && (
              <div className="lt-anchor">
                <button
                  type="button"
                  ref={filter}
                  className="lt-tool"
                  data-filter-open
                  data-label={t.filter}
                  data-on={result.active ? '' : undefined}
                  aria-haspopup="dialog"
                  aria-label={t.filter + suffix}
                  data-rail-tip={t.filter + suffix}
                  aria-controls={`${listId}-filters`}
                  aria-expanded={filterOpen}
                  onClick={openFilters}
                  data-metric={`${metric}-filter-open`}
                >
                  <Icon svg={funnel} />
                  <span className="lt-word">{t.filter}</span>
                  <span data-active>{suffix}</span>
                </button>
                <dialog
                  ref={dialog}
                  id={`${listId}-filters`}
                  className="lt-filters"
                  aria-label={t.filter}
                  onClose={() => {
                    setFilterOpen(false);
                    setDraft(null);
                  }}
                  onClick={(e) => {
                    if (
                      e.target === e.currentTarget &&
                      e.clientY < e.currentTarget.getBoundingClientRect().top
                    )
                      e.currentTarget.close();
                  }}
                >
                  <div className="lt-title">
                    <strong>{t.filter}</strong>
                    <button
                      type="button"
                      aria-label={t.close}
                      data-close
                      onClick={() => dialog.current?.close()}
                      data-metric={`${metric}-filter-close`}
                    >
                      <Icon svg={x} />
                    </button>
                  </div>
                  <div className="lt-groups">
                    {groups.map((group) => (
                      <fieldset key={group.label}>
                        <legend>{group.label}</legend>
                        {group.options.map(({ id, label }) => (
                          <label key={id}>
                            <input
                              type="checkbox"
                              value={id}
                              checked={selected.includes(id)}
                              disabled={preview.counts.get(id) === 0 && !selected.includes(id)}
                              onChange={() => choose(toggle(selected, id))}
                              data-metric={`${metric}-filter-${id}`}
                            />
                            {label}
                            <span data-count>{preview.counts.get(id)}</span>
                          </label>
                        ))}
                      </fieldset>
                    ))}
                  </div>
                  <footer>
                    <button
                      type="button"
                      className="btn btn-primario"
                      data-apply
                      data-one={t.one}
                      data-many={t.many}
                      data-metric={`${metric}-filter-apply`}
                      onClick={() => {
                        update({ filters: selected });
                        dialog.current?.close();
                      }}
                    >
                      {preview.shown === 1 ? t.one : t.many.replace('{n}', String(preview.shown))}
                    </button>
                    <button
                      type="button"
                      className="lt-clear"
                      data-reset
                      onClick={() => choose([])}
                      data-metric={`${metric}-filter-clear`}
                    >
                      {t.clear}
                    </button>
                  </footer>
                </dialog>
              </div>
            )}
            <div className="lt-anchor">
              <button
                type="button"
                className="lt-tool"
                data-sort-open
                data-label={t.order}
                aria-label={`${t.order}: ${short}`}
                data-rail-tip={`${t.order}: ${short}`}
                aria-expanded={menu === 'order'}
                aria-controls={`${listId}-orders`}
                data-metric={`${metric}-order-open`}
                onClick={() => toggleMenu('order')}
              >
                <Icon svg={arrows} />
                <span className="lt-word">{short}</span>
              </button>
              <div
                id={`${listId}-orders`}
                className="lt-orders"
                role="group"
                aria-label={t.order}
                hidden={menu !== 'order'}
              >
                {[
                  {
                    key: '',
                    short: t.original,
                    text: t.original,
                    label: t.original,
                    numeric: false,
                  },
                  ...orders,
                ].map((order) => (
                  <button
                    type="button"
                    key={order.key}
                    data-order={order.key}
                    data-short={order.short}
                    data-numeric={order.numeric ? '' : undefined}
                    aria-pressed={sort === order.key}
                    aria-label={order.label}
                    data-metric={`${metric}-order`}
                    onClick={() => {
                      update({ sort: order.key });
                      setMenu(null);
                      root.current?.querySelector<HTMLButtonElement>('[data-sort-open]')?.focus();
                    }}
                  >
                    {order.text}
                    <Icon svg={check} />
                  </button>
                ))}
              </div>
            </div>
            <div className="vista" role="group" aria-label={views.viewLabel}>
              {layouts.map(([key, label, svg]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={view === key}
                  data-layout={key}
                  aria-label={label}
                  data-rail-tip={label}
                  data-metric={`${metric}-view`}
                  onClick={() => update({ view: key })}
                >
                  <Icon svg={svg} />
                </button>
              ))}
            </div>
            {create?.allowed && create.actions.length > 0 && (
              <div className="lt-anchor">
                <button
                  type="button"
                  className="lt-tool"
                  aria-label={create.label}
                  data-rail-tip={create.label}
                  data-metric={single?.metric ?? `${metric}-new-open`}
                  aria-expanded={single ? undefined : menu === 'create'}
                  aria-controls={single ? undefined : `${listId}-create`}
                  disabled={single?.disabled}
                  onClick={single ? single.run : () => toggleMenu('create')}
                >
                  <Icon svg={plus} />
                </button>
                {!single && (
                  <div
                    id={`${listId}-create`}
                    className="lt-orders"
                    role="group"
                    aria-label={create.label}
                    hidden={menu !== 'create'}
                  >
                    {create.actions.map((action) => (
                      <button
                        key={action.metric}
                        type="button"
                        disabled={action.disabled}
                        data-metric={action.metric}
                        onClick={() => {
                          setMenu(null);
                          action.run();
                        }}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="lt-summary">
          <span role="status" data-recount={t.count}>
            {t.count
              .replace('{n}', String(shown ?? result.shown))
              .replace('{total}', String(model.total))}
          </span>
          {groups.flatMap((group) =>
            group.options.map((option) => {
              const label = `${group.label}: ${option.label}`;
              return (
                <button
                  key={option.id}
                  type="button"
                  data-remove={option.id}
                  hidden={!filters.includes(option.id)}
                  aria-label={t.remove.replace('{label}', label)}
                  data-metric={`${metric}-filter-remove`}
                  onClick={() => {
                    update({ filters: toggle(filters, option.id) });
                    filter.current?.focus();
                  }}
                >
                  {label}
                  <Icon svg={x} size={14} />
                </button>
              );
            }),
          )}
          <button
            type="button"
            className="lt-clear"
            data-clear
            hidden={!result.active && !query}
            data-metric={`${metric}-filter-clear`}
            onClick={() => {
              update({ query: '', filters: [] });
              box.current?.focus();
            }}
          >
            {t.clear}
          </button>
        </div>
      </div>
    </>
  );
}
