/**
 * «Registro»: what has been done in a community, newest first — who did it,
 * to whom and when. A section of the settings; it reads the same record the
 * people's screen used to fold under its list (`/api/saldo/log`). The date's
 * heading turns the order around.
 */

import { useEffect, useState } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { SaldoMessages } from '../../i18n/saldo';
import { formatAt, readLog, readRoles, shortWallet, type DeskLogLine } from '../../lib/accounts';
import { shownOf } from '../../lib/panel-people';
import { Esqueleto, useAguanta } from '../chrome/Esqueleto';

type Read =
  | { readonly at: 'loading' }
  | { readonly at: 'failed' }
  | { readonly at: 'ready'; readonly lines: readonly DeskLogLine[] };

export function PanelRegistro({
  org,
  locale,
  ui,
  columns,
}: {
  readonly org: string;
  readonly locale: SupportedLocale;
  readonly ui: SaldoMessages;
  /** The table's headings: date, who, change. */
  readonly columns: readonly [string, string, string];
}) {
  const [read, setRead] = useState<Read>({ at: 'loading' });
  const [oldest, setOldest] = useState(false);
  // Names only as the people's screen gives them to this reader; anybody else stays a short wallet.
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const who = (wallet: string): string => names.get(wallet.toLowerCase()) ?? shortWallet(wallet);

  useEffect(() => {
    let current = true;
    setNames(new Map());
    void fetch(`/api/saldo/roles?cuenta=${encodeURIComponent(org)}`, {
      headers: { accept: 'application/json' },
    })
      .then(async (response) => (response.ok ? readRoles(await response.json()) : null))
      .catch(() => null)
      .then((people) => {
        if (!current || people === null) return;
        const known = people.roles.members.flatMap((member): [string, string][] => {
          const { name } = shownOf(member);
          return name === null ? [] : [[member.wallet.toLowerCase(), name]];
        });
        setNames(new Map(known));
      });
    return () => {
      current = false;
    };
  }, [org]);

  useEffect(() => {
    let current = true;
    setRead({ at: 'loading' });
    void fetch(`/api/saldo/log?cuenta=${encodeURIComponent(org)}`, {
      headers: { accept: 'application/json' },
    })
      .then(async (response) => (response.ok ? readLog(await response.json()) : null))
      .catch(() => null)
      .then((lines) => {
        if (current) setRead(lines === null ? { at: 'failed' } : { at: 'ready', lines });
      });
    return () => {
      current = false;
    };
  }, [org]);

  // The skeleton holds ≥ 500 ms once it has shown (no flicker on a 300–800 ms answer).
  const espera = useAguanta(read.at === 'loading');
  const visto: Read = espera && read.at !== 'loading' ? { at: 'loading' } : read;

  return (
    <section className="saldo-seccion" aria-label={ui.panel.logTitle} data-panel-log>
      {visto.at === 'loading' && <Esqueleto forma="filas" cara={false} label={ui.loading} />}
      {visto.at === 'failed' && <p className="saldo-nota">{ui.failed}</p>}
      {visto.at === 'ready' && visto.lines.length === 0 && (
        <p className="saldo-nota">{ui.panel.logEmpty}</p>
      )}
      {visto.at === 'ready' && visto.lines.length > 0 && (
        <table className="ajustes-tabla">
          <thead>
            <tr>
              <th scope="col" aria-sort={oldest ? 'ascending' : 'descending'}>
                <button
                  type="button"
                  className="ajustes-orden"
                  onClick={() => setOldest((now) => !now)}
                  data-metric="settings-log-order"
                >
                  {columns[0]} <span aria-hidden="true">{oldest ? '▲' : '▼'}</span>
                </button>
              </th>
              <th scope="col">{columns[1]}</th>
              <th scope="col">{columns[2]}</th>
            </tr>
          </thead>
          <tbody>
            {(oldest ? [...visto.lines].reverse() : visto.lines).map((line) => (
              <tr key={line.seq}>
                <td className="mono saldo-fecha">{formatAt(line.at, locale)}</td>
                <td className="mono saldo-fecha">{who(line.actor)}</td>
                <td>
                  {ui.panel.logAct[line.act] ?? line.act}
                  {line.detail?.['name'] !== undefined && ` · ${line.detail['name']}`}
                  {line.subject !== null && ` → ${who(line.subject)}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
