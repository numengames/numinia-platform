import { useEffect, useRef, useState } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { DeviceWords } from '../../i18n/device-access';
import {
  listDevices,
  revokeDevice,
  StaleSession,
  type DeviceSession,
} from '../../lib/device-access-client';
import { usePageIdentity } from '../auth/use-page-identity';
import './device-sessions.css';

interface Props {
  locale: SupportedLocale;
  words: DeviceWords;
}

export function DeviceSessions(props: Props) {
  const { identity, refresh } = usePageIdentity(true);
  const [conflict, setConflict] = useState(false);
  return (
    <>
      {conflict && <p role="alert">{props.words.changed}</p>}
      {identity.status === 'in' && (
        <DeviceList
          key={identity.address}
          {...props}
          address={identity.address}
          refresh={refresh}
          setConflict={setConflict}
        />
      )}
    </>
  );
}

interface ListProps extends Props {
  address: string;
  refresh: () => void;
  setConflict: (value: boolean) => void;
}

function DeviceList({ locale, words, address, refresh, setConflict }: ListProps) {
  const [rows, setRows] = useState<DeviceSession[]>([]);
  const [pending, setPending] = useState<string | null>('refresh');
  const [message, setMessage] = useState<'loading' | 'unavailable' | 'failed' | 'done' | null>(
    'loading',
  );
  const [revision, setRevision] = useState(0);
  const notice = useRef<HTMLParagraphElement>(null);
  // A closed row takes its button with it: the notice is where the keyboard goes on from.
  useEffect(() => {
    if (message === 'done') notice.current?.focus();
  }, [message]);
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' });
  const time = (seconds: number) => {
    const date = new Date(seconds * 1000);
    return <time dateTime={date.toISOString()}>{dates.format(date)}</time>;
  };

  // Read back after each confirmed change: another sign-in may have raced it.
  useEffect(() => {
    let live = true;
    void listDevices().then(
      async (sessions) => {
        if (!live) return;
        // The cookie may have changed between the page and list requests.
        const view = await window.numiniaSession?.fresh();
        if (!live) return;
        if (view?.status !== 'in' || view.address !== address) {
          refresh();
          return;
        }
        setRows(sessions);
        setPending(null);
        setMessage((previous) => (previous === 'done' ? previous : null));
      },
      () => {
        if (!live) return;
        setRows([]);
        setMessage('unavailable');
        setPending(null);
      },
    );
    return () => {
      live = false;
    };
  }, [revision, address, refresh]);

  async function change(target: DeviceSession | 'others' | 'refresh') {
    if (pending !== null) return;
    setConflict(false);
    if (target === 'refresh') return refresh();
    const current = rows.find((row) => row.current);
    if (!current) return;
    setPending(typeof target === 'string' ? target : target.id);
    setMessage(null);
    try {
      await revokeDevice(target, current.id);
      setMessage('done');
    } catch (error) {
      if (error instanceof StaleSession) {
        setRows([]);
        setConflict(true);
        refresh();
      } else {
        setMessage('failed');
        setPending(null);
      }
      return;
    }
    setRevision((value) => value + 1);
  }

  const busy = pending !== null;
  return (
    <div className="device-sessions">
      <h3>{words.title}</h3>
      <p>{words.lifetime}</p>
      {rows.length > 0 && (
        <ul>
          {rows.map((row) => (
            <li key={row.id} aria-current={row.current || undefined}>
              <div>
                <strong>
                  {row.device}
                  {row.current && ` · ${words.current}`}
                </strong>
                <div>
                  {words.started}: {time(row.issuedAt)}
                </div>
                <div>
                  {words.expires}: {time(row.expiresAt)}
                </div>
              </div>
              {!row.current && (
                <button
                  type="button"
                  className="btn btn-fantasma"
                  aria-disabled={busy}
                  aria-label={`${words.close}: ${row.device}, ${dates.format(row.issuedAt * 1000)}`}
                  data-metric="settings-session-revoke"
                  data-espera={pending === row.id ? '' : undefined}
                  onClick={() => void change(row)}
                >
                  {words.close}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="device-actions">
        {rows.length > 1 && (
          <button
            type="button"
            className="btn btn-fantasma"
            aria-disabled={busy}
            data-metric="settings-session-others"
            data-espera={pending === 'others' ? '' : undefined}
            onClick={() => void change('others')}
          >
            {words.others}
          </button>
        )}
        <button
          type="button"
          className="btn btn-fantasma"
          aria-disabled={busy}
          data-metric="settings-session-refresh"
          data-espera={pending === 'refresh' ? '' : undefined}
          onClick={() => void change('refresh')}
        >
          {words.refresh}
        </button>
      </div>
      {message && (
        <p
          ref={notice}
          tabIndex={-1}
          role={message === 'failed' || message === 'unavailable' ? 'alert' : 'status'}
        >
          {words[message]}
        </p>
      )}
    </div>
  );
}
