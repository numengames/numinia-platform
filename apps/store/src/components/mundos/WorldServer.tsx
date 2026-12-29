/**
 * «Servidor», inside a world's administration card: what the house's server
 * room (LAP → Mundos) does, for this world alone — download its zip, stop or
 * start it, move it to the newer build of its engine. It asks the same
 * session-gated endpoint the room asks, and only once the page's own session
 * says the house is looking (the Oracle rank, the one `/api/auth/session`
 * reports): anyone else never makes the request, so it never leaves a refusal
 * in their console. Each act opens the room's own dialog, which the Oracle's
 * wallet signs.
 */

import { useCallback, useEffect, useState } from 'react';
import type { WorldsRoomMessages } from '../../i18n/worlds';
import { isHouseSession } from '../../lib/census-list';
import { pageSessionClient } from '../../lib/island-session';
import { fill, rowPlace, type MachineSummary, type WorldRow } from '../../lib/worlds';
import { ActionDialog } from '../lap/admin/WorldDialogs';
import type { WorldAction } from '../lap/admin/WorldViews';

export interface Fleet {
  readonly wallet: string | null;
  readonly machines: readonly MachineSummary[];
  readonly row: WorldRow;
}

/**
 * This world as the house's server room sees it; null for anyone else, who never makes the
 * request, and when the room does not have it.
 */
export async function houseFleet(worldId: string): Promise<Fleet | null> {
  try {
    const client = await pageSessionClient(window);
    if (!isHouseSession(await client.current())) return null;
    const response = await fetch('/api/admin/worlds', { headers: { accept: 'application/json' } });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      wallet?: unknown;
      machines?: readonly MachineSummary[];
      rows?: readonly WorldRow[];
    };
    const row = (data.rows ?? []).find((entry) => entry.id === worldId);
    return row === undefined
      ? null
      : {
          wallet: typeof data.wallet === 'string' ? data.wallet : null,
          machines: data.machines ?? [],
          row,
        };
  } catch {
    return null;
  }
}

export function WorldServer({
  worldId,
  room,
  title,
  note,
  runs,
  roomLabel,
  roomHref,
  sessionHref,
}: {
  readonly worldId: string;
  readonly room: WorldsRoomMessages;
  readonly title: string;
  readonly note: string;
  /** `{m}` the machine, `{s}` the state. */
  readonly runs: string;
  readonly roomLabel: string;
  readonly roomHref: string;
  readonly sessionHref: string;
}) {
  const [fleet, setFleet] = useState<Fleet | null>(null);
  const [change, setChange] = useState<{
    readonly row: WorldRow;
    readonly action: WorldAction;
  } | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setFleet(await houseFleet(worldId));
  }, [worldId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (fleet === null) return null;
  const { row } = fleet;
  const place = rowPlace(row);
  // A world the room only watches has nothing to stop, start or download.
  const acts: readonly WorldAction[] =
    row.legacy !== null || place === null
      ? []
      : [
          'download',
          ...(row.status === 'running' ? (['stop'] as const) : []),
          ...(row.status === 'stopped' ? (['start'] as const) : []),
          ...(row.update ? (['update'] as const) : []),
        ];
  const listens = (alias: string): boolean =>
    fleet.machines.some((machine) => machine.alias === alias && machine.listens.includes('events'));

  return (
    <section className="mundo-gestion-parte" aria-labelledby="mundo-servidor-t" data-world-server>
      <h3 id="mundo-servidor-t">{title}</h3>
      <p className="saldo-nota">{note}</p>
      {place !== null && (
        <p className="mono mundo-servidor-donde" data-world-server-where>
          {fill(runs, { m: place.server, s: room.status[row.status] })}
        </p>
      )}
      <div className="mundo-enlaces">
        {acts.map((action) => (
          <button
            key={action}
            type="button"
            className="btn btn-fantasma"
            onClick={() => setChange({ row, action })}
            data-world-server-act={action}
            data-metric={`world-server-${action}`}
          >
            {room.actions[action as 'download' | 'stop' | 'start' | 'update']}
          </button>
        ))}
        <a className="btn btn-fantasma" href={roomHref} data-metric="world-server-room">
          {roomLabel}
        </a>
      </div>
      <div data-worlds-panel>
        <ActionDialog
          change={change}
          onClose={() => setChange(null)}
          onChanged={() => void load()}
          onDownloadFirst={(target) => setChange({ row: target, action: 'download' })}
          room={room}
          wallet={fleet.wallet}
          sessionHref={sessionHref}
          warning={null}
          listens={listens}
        />
      </div>
    </section>
  );
}
