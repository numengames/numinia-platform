/**
 * «Registro»: what has been done in a community, newest first — who did it,
 * to whom and when. A tab of the settings; it reads the same record the
 * people's screen used to fold under its list (`/api/saldo/log`).
 */

import { useEffect, useState } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { SaldoMessages } from '../../i18n/saldo';
import { formatAt, readLog, shortWallet, type DeskLogLine } from '../../lib/accounts';
import { LunaEspera } from '../chrome/LunaEspera';

type Read =
  | { readonly at: 'loading' }
  | { readonly at: 'failed' }
  | { readonly at: 'ready'; readonly lines: readonly DeskLogLine[] };

export function PanelRegistro({
  org,
  locale,
  ui,
}: {
  readonly org: string;
  readonly locale: SupportedLocale;
  readonly ui: SaldoMessages;
}) {
  const [read, setRead] = useState<Read>({ at: 'loading' });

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

  return (
    <section className="saldo-seccion" aria-label={ui.panel.logTitle} data-panel-log>
      {read.at === 'loading' && (
        <div className="saldo-estado" role="status">
          <LunaEspera /> {ui.loading}
        </div>
      )}
      {read.at === 'failed' && <p className="saldo-nota">{ui.failed}</p>}
      {read.at === 'ready' && read.lines.length === 0 && (
        <p className="saldo-nota">{ui.panel.logEmpty}</p>
      )}
      {read.at === 'ready' && read.lines.length > 0 && (
        <ol className="saldo-registro">
          {read.lines.map((line) => (
            <li key={line.seq}>
              <span className="mono saldo-fecha">{formatAt(line.at, locale)}</span>
              <span>
                {ui.panel.logAct[line.act] ?? line.act}
                {line.detail?.['name'] !== undefined && ` · ${line.detail['name']}`}
                {line.subject !== null && ` → ${shortWallet(line.subject)}`}
              </span>
              <span className="mono saldo-fecha">{shortWallet(line.actor)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
