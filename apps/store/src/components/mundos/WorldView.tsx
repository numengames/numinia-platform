/**
 * A world's record page: the islands for whoever manages the world. `WorldEdit` is what the pencil
 * opens (who can enter and, for the house, name, owner, server and engine version; the functions,
 * the AIs, the profile and the server's own acts under «More management»); `WorldPower` opens the
 * server room's own dialogs, which the Oracle's wallet signs; `WorldSpend` shows what the world
 * spends and weighs. Each write goes through the door it already had, and that door decides.
 * Nothing is stored.
 */

import { useEffect, useMemo, useState } from 'react';
import type { WorldRecordWords } from '../../i18n/ficha-mundo';
import type { PlacementMessages, WorldPageMessages } from '../../i18n/mundos';
import type { WorldProfileWords } from '../../i18n/world-profile';
import type { WorldsRoomMessages } from '../../i18n/worlds';
import {
  fill,
  formatEuros,
  readRoles,
  readStatement,
  type DeskRoles,
  type DeskStatement,
} from '../../lib/accounts';
import { renameWorld, setWorldPrivacy } from '../../lib/mundos';
import { runwayOf } from '../../lib/saldo-view';
import { enterersOf, personLabel, shownPeople } from '../../lib/world-people';
import { gestionFromHash, type ProfileGap } from '../../lib/world-profile';
import { engineVersion, rowPlace } from '../../lib/worlds';
import { ActionDialog } from '../lap/admin/WorldDialogs';
import { PlaceDialog, type PlaceAsk } from '../lap/admin/WorldPlace';
import type { WorldAction } from '../lap/admin/WorldViews';
import { PanelGlyph } from '../panel/PanelGlyph';
import { AiSection } from './AiSection';
import { FunctionsSection } from './FunctionsSection';
import { useWorldDoor } from './use-world-door';
import { houseFleet, WorldServer, type Fleet } from './WorldServer';

/** What the «Ficha del mundo» card says: where the profile lives and what it lacks. */
export interface ProfileCard {
  /** `worlds/<id>/profile.yaml`, in the community's archive. */
  readonly path: string;
  readonly hasProfile: boolean;
  readonly gaps: readonly ProfileGap[];
  /** The community that keeps the archive, when the register knows it. */
  readonly community: string | null;
  readonly words: WorldProfileWords['manage'];
}

/** «Ficha del mundo», read-only, for whoever runs the world: where the profile lives, what it still lacks. */
function ProfileSection({ card }: { readonly card: ProfileCard }) {
  const { words } = card;
  return (
    <section
      className="mundo-gestion-parte mundo-ficha"
      aria-labelledby="mundo-ficha-t"
      data-world-profile-card
    >
      <h3 id="mundo-ficha-t">{words.title}</h3>
      <p className="saldo-nota">
        {card.community === null
          ? words.whereNoCommunity
          : fill(words.where, { x: card.community })}
      </p>
      <p>
        <code className="mundo-ficha-ruta" data-world-profile-path>
          {card.path}
        </code>
      </p>
      {!card.hasProfile && (
        <p className="saldo-nota" data-world-profile-none>
          {words.noProfile}
        </p>
      )}
      {card.gaps.length === 0 ? (
        <p className="mundo-ficha-lista" data-world-profile-complete>
          <PanelGlyph name="check-circle" size={16} />
          {words.complete}
        </p>
      ) : (
        <>
          <p className="saldo-nota">{words.missing}</p>
          <ul className="mundo-ficha-falta" data-world-profile-gaps>
            {card.gaps.map((gap) => (
              <li key={gap} data-world-profile-gap={gap}>
                {words.gaps[gap]}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="saldo-nota">{words.readOnly}</p>
    </section>
  );
}

/**
 * «Quién entra», read from the organization's roles — what the till already says to people in
 * it and to the house: nothing is asked twice and nothing is made up. Where the till does not
 * answer, the section says so.
 */
function Enters({ org, words }: { readonly org: string; readonly words: WorldPageMessages }) {
  const [view, setView] = useState<DeskRoles | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    fetch(`/api/saldo/roles?cuenta=${encodeURIComponent(org)}`, {
      headers: { accept: 'application/json' },
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((json: unknown) => {
        if (!current) return;
        const roles = readRoles(json)?.roles ?? null;
        setView(roles);
        setFailed(roles === null);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [org]);

  const found = useMemo(() => (view === null ? null : enterersOf(view)), [view]);

  if (found === null) {
    return (
      <section
        className="mundo-gestion-parte mundo-entran"
        aria-labelledby="mundo-entran-t"
        data-world-enters-pending
      >
        <h3 id="mundo-entran-t">{words.enters.title}</h3>
        {failed && <p className="saldo-nota">{words.failed}</p>}
      </section>
    );
  }
  const { list, rest } = shownPeople(found.people);
  return (
    <section
      className="mundo-gestion-parte mundo-entran"
      aria-labelledby="mundo-entran-t"
      data-world-enters
    >
      <h3 id="mundo-entran-t">{words.enters.title}</h3>
      {found.everyone ? (
        <p className="saldo-nota">{words.enters.everyone}</p>
      ) : (
        found.roles.length > 0 && (
          <>
            <p className="saldo-nota">{words.enters.roles}</p>
            <p className="saldo-chips">
              {found.roles.map((role) => (
                <span key={role.id} className="saldo-chip" data-world-enter-role>
                  {role.name}
                </span>
              ))}
            </p>
          </>
        )
      )}
      <p className="saldo-nota">{words.enters.owners}</p>
      <h4 className="etiqueta">{words.enters.people}</h4>
      {list.length === 0 ? (
        <p className="saldo-nota">{words.enters.none}</p>
      ) : (
        <ul className="mundo-gente" data-world-people>
          {list.map((member) => (
            <li key={member.wallet} data-world-person>
              {personLabel(member)}
            </li>
          ))}
          {rest > 0 && <li className="saldo-nota">{fill(words.enters.more, { n: rest })}</li>}
        </ul>
      )}
    </section>
  );
}

/** What a button of the page asks the server room to do with this world. */
const ACT_EVENT = 'world:act';

/** «Turn on», «turn off» and «update»: the server room's own dialogs, for the house alone. */
export function WorldPower({
  worldId,
  room,
  noPower,
  confirmId,
  action,
  sessionHref,
}: {
  readonly worldId: string;
  readonly room: WorldsRoomMessages;
  /** Said when the room cannot do it with this world. */
  readonly noPower: string;
  /** The confirmation step whose «yes» comes here. */
  readonly confirmId: string;
  readonly action: 'start' | 'stop';
  readonly sessionHref: string;
}) {
  const [fleet, setFleet] = useState<Fleet | null>(null);
  const [asked, setAsked] = useState<WorldAction | null>(null);
  const [none, setNone] = useState(false);

  useEffect(() => {
    const ask = async (wanted: WorldAction): Promise<void> => {
      const read = await houseFleet(worldId);
      const ready =
        wanted === 'stop'
          ? read?.row.status === 'running'
          : wanted === 'start'
            ? read?.row.status === 'stopped'
            : Boolean(read?.row.update);
      // A world the room only watches has nothing to stop, start or update.
      const can = read !== null && read.row.legacy === null && rowPlace(read.row) !== null && ready;
      setNone(!can);
      setFleet(read);
      setAsked(can ? wanted : null);
    };
    const onYes = (event: Event): void => {
      if ((event as CustomEvent<string>).detail === confirmId) void ask(action);
    };
    const onAct = (event: Event): void => void ask((event as CustomEvent<WorldAction>).detail);
    document.addEventListener('confirm:yes', onYes);
    document.addEventListener(ACT_EVENT, onAct);
    return () => {
      document.removeEventListener('confirm:yes', onYes);
      document.removeEventListener(ACT_EVENT, onAct);
    };
  }, [worldId, confirmId, action]);

  return (
    <div data-worlds-panel data-world-power>
      {none && (
        <p className="mh-fallo" role="alert">
          {noPower}
        </p>
      )}
      <ActionDialog
        change={fleet !== null && asked !== null ? { row: fleet.row, action: asked } : null}
        onClose={() => setAsked(null)}
        onChanged={() => window.location.reload()}
        onDownloadFirst={() => setAsked('download')}
        room={room}
        wallet={fleet?.wallet ?? null}
        sessionHref={sessionHref}
        warning={null}
        listens={(alias) =>
          fleet?.machines.some(
            (machine) => machine.alias === alias && machine.listens.includes('events'),
          ) ?? false
        }
      />
    </div>
  );
}

const pencil = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-record-edit]');

export function WorldEdit({
  worldId,
  w,
  words,
  room,
  placement,
  name,
  isPrivate,
  account,
  owner,
  house,
  url,
  awake,
  fixture,
  listId,
  agentsId,
  roomHref,
  sessionHref,
  profile,
}: {
  readonly worldId: string;
  readonly w: WorldRecordWords;
  readonly words: WorldPageMessages;
  readonly room: WorldsRoomMessages;
  readonly placement: PlacementMessages;
  readonly name: string;
  readonly isPrivate: boolean;
  /** The account the world belongs to; `person`: a person's own. */
  readonly account: { readonly id: string; readonly person: boolean };
  readonly owner: string;
  readonly house: boolean;
  readonly url: string | null;
  /** The world is on: only then is its own door asked for the agents of the list. */
  readonly awake: boolean;
  /** DATA_SOURCE=fixture: the world's door is an in-memory stand-in. */
  readonly fixture: boolean;
  readonly listId: string;
  /** Where the agents' cards are made before they join the list. */
  readonly agentsId: string;
  readonly roomHref: string;
  readonly sessionHref: string;
  readonly profile: ProfileCard;
}) {
  const door = useWorldDoor(worldId, url, fixture);
  const [title, setTitle] = useState(name);
  const [closed, setClosed] = useState(isPrivate);
  const [fleet, setFleet] = useState<Fleet | null>(null);
  const [placing, setPlacing] = useState<PlaceAsk | null>(null);
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<readonly string[]>([]);
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (!awake) return undefined;
    let live = true;
    // The list's own script touches the page as it loads: only the browser may bring it.
    void Promise.all([door.list(), import('../piezas/lista-cliente')]).then(([read, pieces]) => {
      const list = document.getElementById(listId);
      const made = document.getElementById(agentsId);
      if (!live || !read.ok || list === null || made === null) return;
      pieces.addItems(
        agentsId,
        read.value.map((agent) => {
          const fact = agent.present ? w.insideNow : w.outsideNow;
          return {
            id: `agent-${agent.id}`,
            name: agent.name,
            text: agent.role ?? '',
            bottom: [{ icono: 'planet' as const, etiqueta: w.fact, valor: fact, lectura: fact }],
            cells: { kind: w.agent, fact },
            filters: ['agent'],
          };
        }),
      );
      list.append(...made.children);
      pieces.refreshList(listId);
    });
    return () => {
      live = false;
    };
  }, [door, awake, listId, agentsId, w]);

  useEffect(() => {
    if (!house) return undefined;
    let live = true;
    void houseFleet(worldId).then((read) => {
      if (live) setFleet(read);
    });
    return () => {
      live = false;
    };
  }, [house, worldId]);

  // The management addresses (#gestion/ia) open the pencil and, for its sections, the fold.
  useEffect(() => {
    const read = (): void => {
      if (gestionFromHash(location.hash) === null) return;
      setMore(true);
      if (pencil()?.getAttribute('aria-expanded') === 'false') pencil()?.click();
    };
    // After the page's own scripts are listening.
    const wait = setTimeout(read, 0);
    window.addEventListener('hashchange', read);
    return () => {
      clearTimeout(wait);
      window.removeEventListener('hashchange', read);
    };
  }, []);

  const cancel = (): void => {
    setTitle(name);
    setClosed(isPrivate);
    setProblems([]);
    if (gestionFromHash(location.hash) !== null) {
      history.replaceState(null, '', location.pathname + location.search);
    }
    pencil()?.click();
    pencil()?.focus();
  };

  const save = async (): Promise<void> => {
    setSaving(true);
    const failed: string[] = [];
    const named = title.trim();
    if (house && named !== '' && named !== name) {
      if (!(await renameWorld(fetch, worldId, named)).ok) failed.push(w.nameFailed);
    }
    if (closed !== isPrivate) {
      const changed = await setWorldPrivacy(fetch, worldId, closed);
      if (!changed.ok) {
        failed.push(changed.why === 'forbidden' ? words.privacy.forbidden : words.privacy.failed);
      }
    }
    if (failed.length > 0) {
      setProblems(failed);
      setSaving(false);
      return;
    }
    location.replace(location.pathname + location.search);
  };

  const place = fleet === null ? null : rowPlace(fleet.row);
  const build = fleet?.row.order?.image;
  const closedNote = account.person ? words.privacy.personPrivateNote : words.privacy.privateNote;
  return (
    <div className="mundo-editar" data-world-manage>
      <form
        className="mundo-editar"
        data-world-edit
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <header>
          <button
            type="button"
            className="btn btn-fantasma"
            onClick={cancel}
            disabled={saving}
            data-metric="world-edit-cancel"
          >
            ‹ {w.cancel}
          </button>
        </header>
        {house && (
          <div className="campo">
            <label htmlFor="mundo-nombre">{w.name}</label>
            <input
              id="mundo-nombre"
              value={title}
              maxLength={80}
              required
              disabled={saving}
              onChange={(event) => setTitle(event.target.value)}
              data-metric="world-edit-name"
            />
          </div>
        )}
        <div className="campo">
          <label htmlFor="mundo-acceso">{w.who}</label>
          <select
            id="mundo-acceso"
            value={closed ? 'private' : 'public'}
            disabled={saving}
            aria-describedby="mundo-acceso-nota"
            onChange={(event) => setClosed(event.target.value === 'private')}
            data-metric="world-edit-access"
          >
            <option value="public">{w.isPublic}</option>
            <option value="private">{account.person ? w.isPersonal : w.isPrivate}</option>
          </select>
          <small id="mundo-acceso-nota">{closed ? closedNote : words.privacy.publicNote}</small>
        </div>
        {house && (
          <>
            <div className="campo">
              <b>{w.owner}</b>
              <div className="fila">
                <span data-world-owner>{owner}</span>
                <button
                  type="button"
                  className="btn btn-fantasma"
                  onClick={() => setPlacing({ worlds: [{ id: worldId, title: name }] })}
                  data-metric="world-edit-owner"
                >
                  {w.changeOwner}
                </button>
              </div>
            </div>
            <div className="campo">
              <b>{w.server}</b>
              <span data-world-server-name>{place?.server ?? '—'}</span>
            </div>
            <div className="campo">
              <b>{w.version}</b>
              <div className="fila">
                <span>{build === undefined ? '—' : engineVersion(build, null)}</span>
                {fleet?.row.update && (
                  <button
                    type="button"
                    className="btn btn-fantasma"
                    onClick={() =>
                      document.dispatchEvent(
                        new CustomEvent<WorldAction>(ACT_EVENT, { detail: 'update' }),
                      )
                    }
                    data-metric="world-edit-version"
                  >
                    {room.actions.update}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        {problems.length > 0 && (
          <div className="mh-fallo" role="alert">
            {problems.map((problem) => (
              <p key={problem}>{problem}</p>
            ))}
          </div>
        )}
        <div className="fila">
          <button
            type="submit"
            className="btn btn-primario"
            disabled={saving}
            data-metric="world-edit-save"
          >
            {saving ? w.saving : w.save}
          </button>
        </div>
      </form>
      <details open={more} onToggle={(event) => setMore(event.currentTarget.open)}>
        <summary data-metric="world-edit-more">{w.more}</summary>
        {more && (
          <>
            {!account.person && <Enters org={account.id} words={words} />}
            <AiSection door={door} words={words.ai} retryLabel={words.retry} />
            <FunctionsSection
              door={door}
              words={words.functions}
              aiFailures={words.ai.failures}
              retryLabel={words.retry}
            />
            <ProfileSection card={profile} />
            {house && (
              <WorldServer
                worldId={worldId}
                room={room}
                title={words.manage.server}
                note={words.manage.serverNote}
                runs={words.manage.serverRuns}
                roomLabel={words.manage.serverRoom}
                roomHref={roomHref}
                sessionHref={sessionHref}
              />
            )}
          </>
        )}
      </details>
      {house && (
        <PlaceDialog
          ask={placing}
          words={placement}
          onClose={() => setPlacing(null)}
          onPlaced={() => window.location.reload()}
        />
      )}
    </div>
  );
}

const NONE = '—';
const MEGABYTE = 1_000_000;

/** What the world spends, from its account's statement, and what it weighs, from its machine. */
export function WorldSpend({
  worldId,
  accountId,
  lang,
  w,
  house,
  topUpHref,
}: {
  readonly worldId: string;
  readonly accountId: string;
  readonly lang: string;
  readonly w: WorldRecordWords;
  readonly house: boolean;
  readonly topUpHref: string;
}) {
  const [reading, setReading] = useState(true);
  const [sheet, setSheet] = useState<DeskStatement | null>(null);
  const [bytes, setBytes] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    const query = new URLSearchParams({ cuenta: accountId, rango: '30d' });
    fetch(`/api/saldo/statement?${query.toString()}`, { headers: { accept: 'application/json' } })
      .then(async (response) => (response.ok ? readStatement(await response.json()) : null))
      .catch(() => null)
      .then((read) => {
        if (!live) return;
        setSheet(read);
        setReading(false);
      });
    if (house) {
      void houseFleet(worldId).then((read) => {
        if (live) setBytes(read?.row.versions?.find((one) => one.published)?.bytes ?? null);
      });
    }
    return () => {
      live = false;
    };
  }, [worldId, accountId, house]);

  const mine = sheet?.worlds?.find((one) => one.worldId === worldId);
  const euros = (cents: number | undefined): string =>
    cents === undefined ? NONE : formatEuros(cents, lang);
  const day = new Date().toISOString().slice(0, 10);
  const lines = sheet?.lines.filter((one) => one.worldId === worldId && one.day === day) ?? [];
  const today =
    lines.length === 0 ? undefined : lines.reduce((sum, one) => sum + Math.abs(one.amountCents), 0);
  const runway = sheet === null ? null : runwayOf(sheet.balanceCents, sheet.pace);
  const price = mine === undefined ? undefined : sheet?.tariff?.sizes[mine.size];
  const most = Math.max(price?.runningCentsPerDay ?? 0, price?.stoppedCentsPerDay ?? 0);
  const megabytes =
    bytes === null
      ? null
      : new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(bytes / MEGABYTE);
  const prices = [
    { label: w.onDay, cents: price?.runningCentsPerDay },
    { label: w.offDay, cents: price?.stoppedCentsPerDay },
  ];
  return (
    <div className="mundo-graficas" data-world-charts>
      <section aria-labelledby="mundo-gasto">
        <h2 id="mundo-gasto">{w.spend}</h2>
        {mine === undefined ? (
          <p role="status">{reading ? w.reading : w.noSpend}</p>
        ) : (
          <>
            <dl className="mundo-cifras">
              <div>
                <dt>{w.today}</dt>
                <dd>{euros(today)}</dd>
              </div>
              <div>
                <dt>{w.month}</dt>
                <dd>{euros(mine.cents)}</dd>
              </div>
              <div>
                <dt>{w.days}</dt>
                <dd>
                  {runway?.kind === 'days' ? runway.days : runway?.kind === 'empty' ? 0 : NONE}
                </dd>
              </div>
            </dl>
            {prices.map(({ label, cents }) => (
              <div key={label} className="mundo-barra">
                <span>{label}</span>
                <b>{euros(cents)}</b>
                {cents !== undefined && most > 0 && (
                  <progress max={most} value={cents} aria-label={label} />
                )}
              </div>
            ))}
          </>
        )}
        <a className="btn btn-fantasma" href={topUpHref} data-metric="world-top-up">
          {w.topUp}
        </a>
      </section>
      <section aria-labelledby="mundo-peso">
        <h2 id="mundo-peso">
          {w.weighs}
          {megabytes !== null && ` · ${megabytes} MB`}
        </h2>
        {megabytes === null && <p>{w.noWeight}</p>}
      </section>
    </div>
  );
}
