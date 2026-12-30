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

import type { SupportedLocale } from '@numinia/domain';
import { useEffect, useState } from 'react';
import type { ListHeadWords } from '../../i18n/list-head';

import type { PanelGatheringsMessages } from '../../i18n/panel-gatherings';
import type { PanelMessages } from '../../i18n/panel';
import type { GatheringRow, Gatherings, GatheringsMap } from '../../lib/panel-encounters';
import { PanelFrame } from './PanelFrame';
import { PanelGlyph } from './PanelGlyph';
import { ListToolbar, SortHeads, useListToolbar } from '../chrome/ListToolbar';

type When = 'upcoming' | 'held';

/** A row with what the list asks of it: whether it is to come, and its place in time (earliest 0). */
interface Placed {
  readonly row: GatheringRow;
  readonly when: When;
  readonly at: number;
}

/** The lists made with the site, then the community's calendar of this moment once it answers. */
function useLiveGatherings(made: Gatherings | null, locale: SupportedLocale): Gatherings | null {
  const [live, setLive] = useState<Gatherings | null>(null);
  const id = made?.community.id;
  useEffect(() => {
    if (id === undefined) return;
    const gone = new AbortController();
    void fetch(`/api/community-encounters?comunidad=${encodeURIComponent(id)}&locale=${locale}`, {
      headers: { accept: 'application/json' },
      signal: gone.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((json: unknown) => {
        const found = json as Partial<Gatherings> | null;
        if (
          found?.community?.id === id &&
          Array.isArray(found.upcoming) &&
          Array.isArray(found.held)
        )
          setLive(found as Gatherings);
      })
      .catch(() => undefined);
    return () => gone.abort();
  }, [id, locale]);
  return live?.community.id === id ? live : made;
}

function Lists({
  locale,
  entry: made,
  ui,
  list,
}: {
  readonly locale: SupportedLocale;
  readonly entry: Gatherings | null;
  readonly ui: PanelGatheringsMessages;
  readonly list: ListHeadWords;
}) {
  const configure = useListToolbar();
  const entry = useLiveGatherings(made, locale);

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
  const model = configure({
    items: all,
    describe: ({ row, when }) => ({ text: `${row.title} ${row.where}`, filters: [when] }),
    groups: [
      {
        label: list.state,
        options: [
          { id: 'upcoming', label: ui.upcoming },
          { id: 'held', label: ui.held },
        ],
      },
    ],
    columns: [
      {
        key: 'encounter',
        label: list.encounter,
        alphabetical: true,
        value: ({ row }) => row.title,
      },
      { key: 'date', label: list.date, numeric: true, value: ({ at }) => at },
      { key: 'place', label: list.place, value: ({ row }) => row.where },
      { key: 'state', label: list.state, value: ({ when }) => (when === 'upcoming' ? 0 : 1) },
    ],
  });
  const { shown, view: layout } = model;
  const state = (when: When): string => (when === 'upcoming' ? ui.upcoming : ui.held);
  const metricOf = (when: When): string =>
    when === 'upcoming' ? 'panel-gatherings-upcoming' : 'panel-gatherings-held';

  return (
    <section className="encuentros gente-lista" data-gatherings={entry.community.id}>
      <ListToolbar
        model={model}
        locale={locale}
        listId="encuentros"
        list={list}
        search={{ id: 'encuentros-buscar', label: list.searchEncounters }}
        metric="panel-gatherings"
      />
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
        <ul className="encuentros-lista" id="encuentros" data-view={layout}>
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
                <SortHeads model={model} list={list} metric="panel-gatherings" />
              </tr>
            </thead>
            <tbody id="encuentros" data-view={layout}>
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
        <a
          className="btn btn-fantasma"
          href={entry.community.calendar}
          data-metric="panel-gatherings-subscribe"
        >
          {ui.subscribe}
        </a>{' '}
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
      {(team) => (
        <Lists
          key={team.id}
          locale={locale}
          entry={gatherings[team.id] ?? null}
          ui={ui}
          list={list}
        />
      )}
    </PanelFrame>
  );
}
