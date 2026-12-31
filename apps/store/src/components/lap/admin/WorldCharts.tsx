/**
 * The charts of the house's worlds room: the fleet's four figures, a column a
 * server that rises with its worlds (running, filled; stopped, hatched), and
 * under them the servers side by side — where each stands, its worlds as
 * squares, its disk and the memory its running worlds ask for, what it costs.
 * A press on a column marks its server. Everything is the servers room's own
 * model (lib/servers.ts): the two rooms never say different things.
 */

import { useState } from 'react';
import type { ListHeadWords } from '../../../i18n/list-head';
import type { ServersWords } from '../../../i18n/servers';
import type { WorldsRoomMessages } from '../../../i18n/worlds';
import { fill } from '../../../lib/accounts';
import type { ServerCard } from '../../../lib/servers';
import { styleRef } from '../../../lib/style-ref';

const GB = 1024 ** 3;
/** Under this share of free disk a server's bar warns: the one measure here that can fill. */
const DISK_LOW = 0.15;

/** A column segment's share of the pile: `flex-grow` through the CSSOM (no style attribute), and a flag the stylesheet hides an empty one by. */
function grow(share: number): { ref: ReturnType<typeof styleRef>; 'data-empty'?: '' } {
  return share === 0
    ? { ref: styleRef({ 'flex-grow': '0' }), 'data-empty': '' }
    : { ref: styleRef({ 'flex-grow': String(share) }) };
}

function oneDecimal(value: number, lang: string | undefined): string {
  return value.toLocaleString(lang, { maximumFractionDigits: 1 });
}

function Measure({
  label,
  text,
  share,
  warn = false,
}: {
  readonly label: string;
  readonly text: string;
  /** 0 to 1; null while the figure is missing, and then no bar is drawn. */
  readonly share: number | null;
  readonly warn?: boolean;
}) {
  return (
    <div className="srv-medida" data-warn={warn ? '' : undefined}>
      <span>
        <span>{label}</span>
        <span className={share === null ? 'srv-falta' : undefined}>{text}</span>
      </span>
      {share !== null && (
        <span className="barra-g" aria-hidden="true">
          <span ref={styleRef({ width: `${Math.min(100, Math.round(share * 100))}%` })} />
        </span>
      )}
    </div>
  );
}

export function WorldCharts({
  cards,
  figures,
  list,
  room,
  servers,
  serversHref,
  lang,
}: {
  readonly cards: readonly ServerCard[];
  readonly figures: { readonly total: number; readonly running: number; readonly stopped: number };
  readonly list: ListHeadWords;
  readonly room: WorldsRoomMessages;
  readonly servers: ServersWords;
  readonly serversHref: string;
  readonly lang: string | undefined;
}) {
  const [marked, setMarked] = useState<string | null>(null);
  const people = cards.reduce((sum, card) => sum + card.people, 0);
  const tallest = Math.max(1, ...cards.map((card) => card.worlds.length));
  const region = (code: string | null): string => {
    if (code === null) return servers.missing;
    try {
      return (
        new Intl.DisplayNames(lang === undefined ? [] : [lang], { type: 'region' }).of(code) ?? code
      );
    } catch {
      return code;
    }
  };

  return (
    <>
      <dl className="cifras">
        {(
          [
            ['total', room.stats.total, figures.total],
            ['running', room.stats.running, figures.running],
            ['stopped', room.stats.stopped, figures.stopped],
            ['people', list.peopleInside, people],
          ] as const
        ).map(([key, label, value]) => (
          <div key={key} className="cifra" data-figure={key}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <section className="por-servidor" aria-labelledby="mundos-por-servidor">
        <h2 id="mundos-por-servidor">{list.byServer}</h2>
        <div className="columnas-marco">
          <p className="columnas-leyenda" aria-hidden="true">
            <span data-key="running">{room.stats.running}</span>
            <span data-key="stopped">{room.stats.stopped}</span>
          </p>
          <div className="columnas">
            {cards.map((card) => {
              const stopped = card.worlds.length - card.running;
              return (
                <button
                  key={card.id}
                  type="button"
                  className="columna"
                  aria-pressed={marked === card.id}
                  onClick={() => setMarked(marked === card.id ? null : card.id)}
                  data-chart-server={card.id}
                  data-metric="worlds-chart-server"
                >
                  <span className="columna-cuenta">
                    {fill(servers.runningOf, { n: card.running, m: card.worlds.length })}
                  </span>
                  <span className="columna-pila" aria-hidden="true">
                    <span data-key="room" {...grow(tallest - card.worlds.length)} />
                    <span data-key="stopped" {...grow(stopped)} />
                    <span data-key="running" {...grow(card.running)} />
                  </span>
                  <span className="columna-nombre mono">{card.id}</span>
                </button>
              );
            })}
          </div>
        </div>

        <ul className="srv-matriz">
          {cards.map((card) => {
            const { facts, disk } = card;
            const used = disk === null ? null : disk.totalBytes - disk.freeBytes;
            // A machine kept by hand publishes no order of its worlds: what they ask for is not known.
            const ram = card.state === 'hand' ? null : facts.ramGb;
            const model =
              facts.model === null
                ? servers.missing
                : facts.unconfirmed
                  ? fill(servers.unconfirmed, { v: facts.model })
                  : facts.model;
            const cost =
              facts.eurMonth === null
                ? servers.missing
                : fill(servers.perMonth, {
                    n: facts.eurMonth.toLocaleString(lang, { minimumFractionDigits: 2 }),
                  });
            return (
              <li
                key={card.id}
                className="srv-tarjeta"
                data-server-card={card.id}
                data-marked={marked === card.id ? '' : undefined}
              >
                <p className="srv-cabeza">
                  <strong>{card.id}</strong>
                  <span>
                    {region(facts.country)} · {facts.provider ?? servers.missing} · {model}
                  </span>
                </p>
                <p className="srv-cuadros" role="img" aria-label={servers.worldsMap}>
                  {card.worlds.map((world) => (
                    <span key={world.id} data-on={world.status === 'running' ? '' : undefined} />
                  ))}
                </p>
                <Measure
                  label={servers.running}
                  text={fill(servers.runningOf, { n: card.running, m: card.worlds.length })}
                  share={card.worlds.length === 0 ? 0 : card.running / card.worlds.length}
                />
                <Measure
                  label={servers.diskUsed}
                  text={
                    disk === null || used === null
                      ? servers.missing
                      : fill(servers.reservedOf, {
                          n: oneDecimal(used / GB, lang),
                          m: oneDecimal(disk.totalBytes / GB, lang),
                          u: servers.gb,
                        })
                  }
                  share={disk === null || used === null ? null : used / disk.totalBytes}
                  warn={disk !== null && disk.freeBytes / disk.totalBytes < DISK_LOW}
                />
                <Measure
                  label={servers.memory}
                  text={
                    ram === null
                      ? servers.missing
                      : fill(servers.reservedOf, {
                          n: card.reservedGb,
                          m: ram,
                          u: servers.gb,
                        })
                  }
                  share={ram === null ? null : card.reservedGb / ram}
                  warn={ram !== null && card.reservedGb > ram}
                />
                <p className="srv-pie">
                  {facts.unconfirmed ? fill(servers.unconfirmed, { v: cost }) : cost}
                  {facts.monthly && <> · {servers.monthly}</>}
                  {card.state !== 'open' && <> · {servers.state[card.state]}</>}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="nota">{servers.loadNote}</p>
        <a className="btn btn-fantasma" href={serversHref} data-metric="worlds-servers-room">
          {list.serversRoom}
        </a>
      </section>
    </>
  );
}
