/**
 * «Encuentros» inside the panel (v3, carril 5): the encounters of the
 * organization's community — the community whose file names the
 * organization, or the one the house opened it for — upcoming nearest first
 * and held latest first, each with its page, plus the way to the community's
 * page and its calendar. The lists were made when the site was built
 * (lib/panel-encounters.ts `gatheringsMap`, ./PanelGatherings.astro), the same
 * the community's own page shows; an organization with no community page
 * says so instead of drawing an empty list.
 */

import { useState } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { ListHeadWords } from '../../i18n/list-head';
import { inOrder, type OrderValue } from '../../lib/list-order';
import type { PanelGatheringsMessages } from '../../i18n/panel-gatherings';
import type { PanelMessages } from '../../i18n/panel';
import type { GatheringRow, Gatherings, GatheringsMap } from '../../lib/panel-encounters';
import { PanelFrame } from './PanelFrame';
import { PanelGlyph } from './PanelGlyph';
import {
  FilterOption,
  PanelListBar,
  SortHeads,
  type ListLayout,
  type ListSort,
} from './PanelListBar';

type When = 'upcoming' | 'held';
type SortKey = 'encounter' | 'date' | 'place' | 'state';
/** A row with what the list asks of it: whether it is to come, and its place in time (earliest 0). */
interface Placed {
  readonly row: GatheringRow;
  readonly when: When;
  readonly at: number;
}

function Lists({
  entry,
  ui,
  list,
}: {
  readonly entry: Gatherings | null;
  readonly ui: PanelGatheringsMessages;
  readonly list: ListHeadWords;
}) {
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useState<ListLayout>('grid');
  const [only, setOnly] = useState<When | ''>('');
  const [sort, setSort] = useState<ListSort<SortKey> | null>(null);

  if (entry === null) {
    return (
      <div className="saldo-marco" data-gatherings-none>
        <h2>{ui.noCommunity.title}</h2>
        <p className="saldo-nota">{ui.noCommunity.text}</p>
      </div>
    );
  }
  // What is to come first, nearest first; then what was held, latest first — the order they arrive in.
  const held = entry.held.length;
  const all: readonly Placed[] = [
    ...entry.upcoming.map((row, i) => ({ row, when: 'upcoming' as const, at: held + i })),
    ...entry.held.map((row, i) => ({ row, when: 'held' as const, at: held - 1 - i })),
  ];
  const wanted = query.trim().toLowerCase();
  const kept = all.filter(
    ({ row, when }) =>
      (only === '' || when === only) &&
      (wanted === '' || `${row.title} ${row.where}`.toLowerCase().includes(wanted)),
  );
  const valueOf = (placed: Placed, key: SortKey): OrderValue =>
    key === 'encounter'
      ? placed.row.title.toLowerCase()
      : key === 'date'
        ? placed.at
        : key === 'place'
          ? placed.row.where.toLowerCase()
          : placed.when === 'upcoming'
            ? 0
            : 1;
  const shown =
    sort === null ? kept : inOrder(kept, (placed) => valueOf(placed, sort.key), sort.down);
  const state = (when: When): string => (when === 'upcoming' ? list.upcoming : list.held);
  const metricOf = (when: When): string =>
    when === 'upcoming' ? 'panel-gatherings-upcoming' : 'panel-gatherings-held';

  return (
    <section className="encuentros gente-lista" data-gatherings={entry.community.id}>
      <PanelListBar
        id="encuentros"
        list={list}
        searchLabel={list.searchEncounters}
        query={query}
        onQuery={setQuery}
        narrowed={only === '' ? 0 : 1}
        layout={layout}
        onLayout={setLayout}
        metric="panel-gatherings"
        filter={
          <>
            <FilterOption
              on={only === ''}
              onPick={() => setOnly('')}
              metric="panel-gatherings"
              data-when=""
            >
              {list.filterAll}
            </FilterOption>
            <FilterOption
              on={only === 'upcoming'}
              onPick={() => setOnly('upcoming')}
              metric="panel-gatherings"
              data-when="upcoming"
            >
              {list.upcoming}
            </FilterOption>
            <FilterOption
              on={only === 'held'}
              onPick={() => setOnly('held')}
              metric="panel-gatherings"
              data-when="held"
            >
              {list.held}
            </FilterOption>
          </>
        }
        action={
          <a
            className="btn btn-fantasma"
            href={entry.community.calendar}
            data-metric="panel-gatherings-subscribe"
          >
            {ui.subscribe}
          </a>
        }
      />
      <p className="lista-cuenta" data-gatherings-count aria-live="polite">
        {list.countOf.replace('{n}', String(shown.length)).replace('{m}', String(all.length))}
      </p>
      {all.length === 0 && (
        <p className="saldo-nota" data-gatherings-empty>
          {ui.noUpcoming}
        </p>
      )}
      {all.length > 0 && shown.length === 0 && (
        <p className="saldo-nota" data-gatherings-empty>
          {list.noneFound}
        </p>
      )}
      {layout === 'grid' && shown.length > 0 && (
        <ul className="encuentros-lista">
          {shown.map(({ row, when }) => (
            <li key={row.id} className="tarjeta encuentros-fila" data-gathering={row.id}>
              <span className="sedes-icono" aria-hidden="true">
                <PanelGlyph name="calendar-blank" size={18} />
              </span>
              <span className="sedes-cuerpo">
                <a className="encuentros-titulo" href={row.href} data-metric={metricOf(when)}>
                  {row.title}
                </a>
                <span className="small">
                  {row.when} {row.year} · {row.where}
                </span>
                <span className="saldo-chip encuentros-estado" data-gathering-when={when}>
                  {state(when)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {layout === 'list' && shown.length > 0 && (
        <div className="gente-tabla" role="region" aria-label={list.label} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <SortHeads
                  columns={[
                    ['encounter', list.encounter],
                    ['date', list.date],
                    ['place', list.place],
                    ['state', list.state],
                  ]}
                  sort={sort}
                  onSort={setSort}
                  list={list}
                  metric="panel-gatherings"
                />
              </tr>
            </thead>
            <tbody>
              {shown.map(({ row, when }) => (
                <tr key={row.id} data-gathering={row.id}>
                  <td>
                    <a className="encuentros-titulo" href={row.href} data-metric={metricOf(when)}>
                      {row.title}
                    </a>
                  </td>
                  <td>
                    {row.when} {row.year}
                  </td>
                  <td>{row.where}</td>
                  <td>
                    <span className="saldo-chip" data-gathering-when={when}>
                      {state(when)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="saldo-nota">
        {ui.publishNote}{' '}
        <a href={entry.community.href} data-metric="panel-gatherings-community">
          {ui.itsPage}
        </a>
      </p>
    </section>
  );
}

export function PanelEncuentros({
  locale,
  words,
  signIn,
  saldoHref,
  ui,
  gatherings,
  list,
}: {
  readonly locale: SupportedLocale;
  readonly words: PanelMessages;
  readonly signIn: string;
  readonly saldoHref: string;
  readonly ui: PanelGatheringsMessages;
  /** Per organization, its community's encounters, made when the site was built. */
  readonly gatherings: GatheringsMap;
  readonly list: ListHeadWords;
}) {
  return (
    <PanelFrame
      locale={locale}
      face="gatherings"
      words={words}
      signIn={signIn}
      saldoHref={saldoHref}
    >
      {(team) => <Lists key={team.id} entry={gatherings[team.id] ?? null} ui={ui} list={list} />}
    </PanelFrame>
  );
}
