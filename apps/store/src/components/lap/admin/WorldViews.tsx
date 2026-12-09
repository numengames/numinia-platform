/**
 * The worlds room's three ways of looking at the fleet: cards with their
 * cover (the same picture the world shows while it loads), a compact list,
 * and the cards grouped by server — the Tower grouped by organisation, with
 * "show N more" after six. Each card of a world of the fleet carries its own
 * admin code: Show and Change code, one signature each. A world coming back
 * from its zip carries its upload on its card: how much of the zip its
 * machine has, a way to stop it or send it again, and its new admin code.
 */

import { useState } from 'react';
import type { ListHeadWords } from '../../../i18n/list-head';
import type { PlacementMessages } from '../../../i18n/mundos';
import type { WorldsRoomMessages } from '../../../i18n/worlds';
import { formatSize } from '../../../lib/fleet';
import { inOrder, type OrderValue } from '../../../lib/list-order';
import { enterWorldInNewTab } from '../../../lib/mundos';
import { styleRef } from '../../../lib/style-ref';
import {
  buildTag,
  describeStatus,
  engineVersion,
  type EngineRelease,
  fill,
  rowPlace,
  worldUrl,
  type WorldRow,
} from '../../../lib/worlds';
import { communityCover } from '../../../lib/world-index';
import { Card, CardCover } from '../../chrome/Card';
import type { WorldHome } from '../../../lib/worlds-homes';
import { LunaEspera } from '../../chrome/LunaEspera';
import { WorldGlyph } from './WorldGlyph';
import { SortHead, type Order } from './ListControls';
import { WorldVersions, type VersionsView } from './WorldVersions';

/** The columns the list view is put in order by, from its head. */
export type WorldColumn = 'world' | 'state' | 'address';

/**
 * `update`: move a world of the Numinia Engine to its newest build
 * (UpdateWorld); `pin`: hold it on another build, with a reason, and
 * `unpin`: let it follow the fleet again (both PinWorld).
 */
export type WorldAction = 'stop' | 'start' | 'delete' | 'download' | 'update' | 'pin' | 'unpin';
/** What the Oracle asks of a world's own admin code: to see it, or to change it. */
export type CodeMode = 'show' | 'rotate';

/**
 * A zip this tab is bringing back as a world — or into a world that is here as
 * a version, which keeps running and keeps its own state — as its card shows it.
 */
export interface TransferView {
  /** The zip goes into a world that is here as a new version: the world's own state stands. */
  readonly version: boolean;
  /**
   * `sending` its bytes, the machine `checking` it, `cut` or `stopped` on the
   * way, `failed` (a refusal), `half` done before a reload, `matching` a zip
   * picked again against the signed fingerprint, `landed` stopped.
   */
  readonly state:
    'sending' | 'checking' | 'cut' | 'stopped' | 'failed' | 'half' | 'matching' | 'landed';
  readonly machine: string;
  /** Bytes sent, of the zip's `total`. */
  readonly sent: number;
  readonly total: number;
  /** While a zip picked again is hashed: the share done, 0 to 1. */
  readonly matching: number;
  /** What went wrong, in the room's words; null when nothing did. */
  readonly problem: string | null;
  /** Whether "Volver a subir" can send the same zip into the same slot, with no new signature. */
  readonly retry: boolean;
  /** The new world's own admin code, from its machine's 202: shown on its card, never kept. */
  readonly code: string | null;
}

export type TransferAction = 'stop' | 'retry' | 'discard' | 'pick';

/**
 * What a row says about its organization (cut 4): whose it is, a checkbox to
 * choose it for a bulk placement, and the house's «Asignar a una organización».
 * Absent while the room has not the house's list of placements.
 */
export interface PlacementView {
  readonly words: PlacementMessages;
  /** Each world's home; null when the list could not be read (rows say so once, above). */
  readonly homes: ReadonlyMap<string, WorldHome> | null;
  readonly selected: ReadonlySet<string>;
  readonly onToggle: (row: WorldRow) => void;
  readonly onAssign: (row: WorldRow) => void;
  /** Only a world the fleet really has can be placed (not one still arriving from a zip). */
  readonly canPlace: (row: WorldRow) => boolean;
  /** A world's own public page, under the visitor's locale. */
  readonly pageHref: (worldId: string) => string;
  /** Each community's picture by the account that holds its worlds: worn by a world with none of its own. */
  readonly covers?: Readonly<Record<string, string>> | undefined;
}

/** A row's picture: its own, else its organization's community's. */
function rowCover(row: WorldRow, placement: PlacementView | undefined): string | null {
  return row.cover ?? communityCover(placement?.homes?.get(row.id)?.accountId, placement?.covers);
}

interface ViewProps {
  readonly rows: readonly WorldRow[];
  readonly room: WorldsRoomMessages;
  readonly onAction: (row: WorldRow, action: WorldAction) => void;
  readonly onCode: (row: WorldRow, mode: CodeMode) => void;
  /** Card t_a856c570 (2026-10-18): renames an existing world (or server). */
  readonly onRename: (row: WorldRow) => void;
  /** The uploads this tab runs, by world. */
  readonly transfers?: ReadonlyMap<string, TransferView> | undefined;
  readonly onTransfer?: ((row: WorldRow, action: TransferAction) => void) | undefined;
  readonly placement?: PlacementView | undefined;
  /** The newest published engine build: a card names its version with the build's date. */
  readonly release?: EngineRelease | null | undefined;
  /** What the cards need for their «Versiones» block; absent: they show none. */
  readonly versions?: VersionsView | undefined;
}

/** What the short card and the row need beyond the room's own words. */
export interface BriefProps {
  /** How many people are inside each running world that answers, by world. */
  readonly inside: ReadonlyMap<string, number | null>;
  /** The world whose sheet is open, if any. */
  readonly openId: string | null;
  readonly onOpen: (row: WorldRow) => void;
  readonly list: ListHeadWords;
}

/** The page's language, for sizes and numbers; none = the browser's. */
export function pageLang(): string | undefined {
  return typeof document === 'undefined' ? undefined : document.documentElement.lang || undefined;
}

/** A code to read and copy: an admin code. */
export function CodeBox({
  code,
  room,
}: {
  readonly code: string;
  readonly room: WorldsRoomMessages;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="codigo">
      <code className="mono" data-admin-code>
        {code}
      </code>
      <button
        type="button"
        className="btn btn-fantasma"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(code)
            .then(() => setCopied(true))
            .catch(() => undefined);
        }}
        data-metric="worlds-copy"
      >
        {copied ? room.machines.copied : room.machines.copy}
      </button>
    </div>
  );
}

/** The upload that is about the world itself (a world from its zip); none for a zip that is a version of it. */
const ofItself = (transfer: TransferView | undefined): TransferView | undefined =>
  transfer?.version === true ? undefined : transfer;

/** What a world is doing, in one verb: the settled states as they are, a change as what is happening now. */
function StatusPill({
  row,
  room,
  transfer: sent,
}: {
  row: WorldRow;
  room: WorldsRoomMessages;
  transfer: TransferView | undefined;
}) {
  // A zip on its way as a version leaves the world as it is: running, or stopped.
  const transfer = ofItself(sent);
  // An upload this tab runs says its own state: on its way, cut, or refused.
  const stuck =
    transfer?.state === 'failed'
      ? room.import.failedPill
      : transfer?.state === 'cut' || transfer?.state === 'stopped' || transfer?.state === 'half'
        ? room.import.cutPill
        : null;
  if (stuck !== null) {
    return (
      <span
        className="pildora estado-mundo"
        data-status="unreachable"
        data-transfer={transfer?.state}
      >
        {stuck}
      </span>
    );
  }
  const phase =
    transfer?.state === 'sending' || transfer?.state === 'matching'
      ? 'uploading'
      : transfer?.state === 'checking'
        ? 'importing'
        : row.phase;
  const changing =
    row.status === 'changing' || (transfer !== undefined && transfer.state !== 'landed');
  const doing =
    changing &&
    (phase === 'creating' ||
      phase === 'stopping' ||
      phase === 'starting' ||
      phase === 'deleting' ||
      phase === 'uploading' ||
      phase === 'importing' ||
      phase === 'updating' ||
      phase === 'switching')
      ? room.phases[phase]
      : null;
  return (
    <span
      className="pildora estado-mundo"
      data-status={doing === null ? row.status : 'changing'}
      data-phase={doing === null ? undefined : (phase ?? undefined)}
      title={describeStatus(row, room.reasons)}
    >
      {doing === null ? (
        room.status[row.status]
      ) : (
        <>
          <LunaEspera /> {doing}
        </>
      )}
    </span>
  );
}

function Badges({ row, room }: { row: WorldRow; room: WorldsRoomMessages }) {
  if (!row.missingCard && !row.legacy) return null;
  return (
    <span className="marcas">
      {row.legacy && (
        <span className="marca legado" title={room.badges.legacyNote}>
          {room.badges.legacy}
        </span>
      )}
      {row.missingCard && <span className="marca sin-ficha">{room.badges.missingCard}</span>}
    </span>
  );
}

/** §9.8's 4 px capsule with its figure beside, in mono: how much of a zip its machine has. */
function UploadBar({
  sent,
  total,
  label,
}: {
  readonly sent: number;
  readonly total: number;
  readonly label: string;
}) {
  const share = total > 0 ? Math.min(100, Math.floor((sent / total) * 100)) : 0;
  return (
    <div className="barra-fila">
      <div
        className="barra-subida"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={share}
      >
        <span ref={styleRef({ width: `${share}%` })} />
      </div>
      <span className="mono cifra-subida">{share} %</span>
    </div>
  );
}

/** A world's upload, on its card, while this tab runs it: progress, then what to do when it stops. */
function TransferBox({
  row,
  transfer,
  room,
  onTransfer,
}: {
  row: WorldRow;
  transfer: TransferView;
  room: WorldsRoomMessages;
  onTransfer: NonNullable<ViewProps['onTransfer']>;
}) {
  const words = room.import;
  const lang = pageLang();
  const sizes = {
    m: transfer.machine,
    sent: formatSize(transfer.sent, lang),
    total: formatSize(transfer.total, lang),
  };
  const button = (action: TransferAction, label: string) => (
    <button
      type="button"
      className="btn btn-fantasma"
      onClick={() => onTransfer(row, action)}
      data-metric={`worlds-import-${action}`}
    >
      {label}
    </button>
  );
  const state = transfer.state;
  if (state === 'landed') return null;
  if (state === 'sending') {
    return (
      <div className="subida" data-transfer={state}>
        <p className="nota" aria-live="polite">
          {fill(words.uploading, sizes)}
        </p>
        <UploadBar
          sent={transfer.sent}
          total={transfer.total}
          label={fill(words.uploading, sizes)}
        />
        <p className="nota espera">{words.keepOpen}</p>
        <div className="acciones">{button('stop', words.stop)}</div>
      </div>
    );
  }
  if (state === 'checking') {
    return (
      <div className="subida" data-transfer={state}>
        <p className="nota espera">{fill(words.checking, sizes)}</p>
      </div>
    );
  }
  if (state === 'matching') {
    return (
      <div className="subida" data-transfer={state}>
        <p className="nota espera">
          <LunaEspera /> {fill(words.hashing, { p: Math.floor(transfer.matching * 100) })}
        </p>
      </div>
    );
  }
  const said =
    state === 'cut'
      ? fill(words.cut, sizes)
      : state === 'stopped'
        ? fill(words.stopped, sizes)
        : state === 'half'
          ? words.halfDone
          : (transfer.problem ?? words.failedPill);
  return (
    <div className="subida" data-transfer={state}>
      <p className={state === 'stopped' || state === 'half' ? 'nota' : 'fallo'} role="status">
        {said}
      </p>
      {state === 'half' && transfer.problem !== null && (
        <p className="fallo" role="alert">
          {transfer.problem}
        </p>
      )}
      <div className="acciones">
        {state === 'half' && button('pick', words.pickSame)}
        {state !== 'half' && transfer.retry && button('retry', words.retry)}
        {button('discard', words.discard)}
      </div>
    </div>
  );
}

function Actions({
  row,
  room,
  onAction,
}: {
  row: WorldRow;
  room: WorldsRoomMessages;
  onAction: ViewProps['onAction'];
}) {
  const order = row.order;
  // While its machine creates, stops, starts or deletes it, there is nothing to press:
  // the pill says what is happening, and a world not born yet has nothing to open.
  if (row.status === 'changing') {
    const machine = rowPlace(row)?.server ?? '?';
    // A zip on its way that this tab is not sending: another tab's, or one left half done.
    if (row.phase === 'uploading') {
      return (
        <div className="subida" data-transfer="elsewhere">
          {row.upload !== null && (
            <UploadBar
              sent={row.upload.bytes}
              total={row.upload.of}
              label={describeStatus(row, room.reasons)}
            />
          )}
          <p className="nota espera">{fill(room.import.elsewhere, { m: machine })}</p>
        </div>
      );
    }
    if (row.phase === 'importing') {
      return <p className="nota espera">{fill(room.import.checking, { m: machine })}</p>;
    }
    return <p className="nota espera">{room.busyNote}</p>;
  }
  const open = row.legacy?.domain ?? (order?.state === 'running' ? order.domain : null);
  return (
    <div className="acciones">
      {open !== null && (
        <button
          type="button"
          // QA 2026-10-20: a world that answers offers a labelled «Enter», not only an icon.
          className={
            row.status === 'running' ? 'btn btn-primario abrir' : 'btn btn-fantasma btn-icono abrir'
          }
          onClick={() =>
            // The one door (lib/mundos.ts): a new tab with the person's pass, the guest address only when none.
            void enterWorldInNewTab(fetch, row.id, worldUrl(open), (url, target) =>
              window.open(url, target),
            )
          }
          aria-label={row.status === 'running' ? room.actions.enter : room.actions.open}
          data-tip={row.status === 'running' ? undefined : room.actions.open}
          data-metric="worlds-open"
          data-enter={row.status === 'running' ? 'true' : undefined}
        >
          {row.status === 'running' ? (
            <>
              <WorldGlyph name="arrow-square-out" /> {room.actions.enter}
            </>
          ) : (
            <WorldGlyph name="arrow-square-out" />
          )}
        </button>
      )}
      {order && order.state === 'running' && (
        <button
          type="button"
          className="btn btn-fantasma btn-icono"
          onClick={() => onAction(row, 'stop')}
          aria-label={room.actions.stop}
          data-tip={room.actions.stop}
          data-metric="worlds-stop"
        >
          <WorldGlyph name="stop" />
        </button>
      )}
      {order && order.state === 'stopped' && (
        <button
          type="button"
          className="btn btn-fantasma btn-icono"
          onClick={() => onAction(row, 'start')}
          aria-label={room.actions.start}
          data-tip={room.actions.start}
          data-metric="worlds-start"
        >
          <WorldGlyph name="play" />
        </button>
      )}
      {/* A world of the Numinia Engine whose machine takes updates, on an older build than the newest. */}
      {order && row.update && (
        <button
          type="button"
          className="btn btn-fantasma btn-icono"
          onClick={() => onAction(row, 'update')}
          aria-label={room.actions.update}
          data-tip={room.actions.update}
          data-metric="worlds-update"
        >
          <WorldGlyph name="arrows-clockwise" />
        </button>
      )}
      {/* Only on a machine whose door says it takes a pin: never a button the machine would not obey. */}
      {order && row.canPin && row.pin === undefined && (
        <button
          type="button"
          className="btn btn-fantasma btn-icono"
          onClick={() => onAction(row, 'pin')}
          aria-label={room.actions.pin}
          data-tip={room.actions.pin}
          data-metric="worlds-pin"
        >
          <WorldGlyph name="map-pin" />
        </button>
      )}
      {order && row.canPin && row.pin !== undefined && (
        <button
          type="button"
          className="btn btn-fantasma btn-icono"
          onClick={() => onAction(row, 'unpin')}
          aria-label={room.actions.unpin}
          data-tip={room.actions.unpin}
          data-metric="worlds-unpin"
        >
          <WorldGlyph name="x" />
        </button>
      )}
      {order && (
        <button
          type="button"
          className="btn btn-fantasma btn-icono"
          onClick={() => onAction(row, 'download')}
          aria-label={room.actions.download}
          data-tip={room.actions.download}
          data-metric="worlds-download"
        >
          <WorldGlyph name="download-simple" />
        </button>
      )}
      {order && (
        <button
          type="button"
          className="btn btn-fantasma btn-icono peligro"
          onClick={() => onAction(row, 'delete')}
          aria-label={room.actions.delete}
          data-tip={room.actions.delete}
          data-metric="worlds-delete"
        >
          <WorldGlyph name="trash" />
        </button>
      )}
    </div>
  );
}

/** What a card does at its foot: its upload while this tab runs one, else its actions. */
function Foot({
  row,
  room,
  onAction,
  transfer,
  onTransfer,
}: {
  row: WorldRow;
  room: WorldsRoomMessages;
  onAction: ViewProps['onAction'];
  transfer: TransferView | undefined;
  onTransfer: ViewProps['onTransfer'];
}) {
  if (transfer !== undefined && transfer.state !== 'landed' && onTransfer !== undefined) {
    return <TransferBox row={row} transfer={transfer} room={room} onTransfer={onTransfer} />;
  }
  return <Actions row={row} room={room} onAction={onAction} />;
}

/** The cover, or the world's initial on the house's night when the card has none yet. */
export function Cover({
  src,
  title,
  room,
}: {
  src: string | null;
  title: string;
  room: WorldsRoomMessages;
}) {
  return (
    <div className="caratula">
      {src ? (
        <img src={src} alt={fill(room.coverAlt, { t: title })} loading="lazy" decoding="async" />
      ) : (
        <span className="sin-caratula" aria-hidden="true">
          {title.slice(0, 1).toUpperCase()}
        </span>
      )}
    </div>
  );
}

/**
 * A world's own admin code, on its card: see it, or change it, each with one
 * signature. Only a world of the fleet that is not being changed has one to
 * show; a legacy world's code is not the room's to give.
 */
function CodeLine({
  row,
  room,
  onCode,
  onRename,
}: {
  row: WorldRow;
  room: WorldsRoomMessages;
  onCode: ViewProps['onCode'];
  onRename: ViewProps['onRename'];
}) {
  if (row.order === null || row.status === 'changing') return null;
  return (
    <div
      className="codigo-mundo"
      role="group"
      aria-label={fill(room.code.showTitle, { t: row.title })}
      data-code-for={row.id}
    >
      <span className="etiqueta">{room.code.label}</span>
      <button
        type="button"
        className="btn btn-fantasma btn-icono"
        onClick={() => onCode(row, 'show')}
        aria-label={room.code.show}
        data-tip={room.code.show}
        data-metric="worlds-code-show"
      >
        <WorldGlyph name="eye" />
      </button>
      <button
        type="button"
        className="btn btn-fantasma btn-icono"
        onClick={() => onCode(row, 'rotate')}
        aria-label={room.code.rotate}
        data-tip={room.code.rotate}
        data-metric="worlds-code-rotate"
      >
        <WorldGlyph name="arrows-clockwise" />
      </button>
      <button
        type="button"
        className="btn btn-fantasma"
        onClick={() => onRename(row)}
        data-metric="worlds-rename"
        data-rename-for={row.id}
      >
        {room.rename.label}
      </button>
    </div>
  );
}

/** The admin code a world brought back from its zip was born with: on its card, once. */
function NewCode({ row, code, room }: { row: WorldRow; code: string; room: WorldsRoomMessages }) {
  return (
    <div className="codigo-nuevo" data-new-code={row.id}>
      <p className="etiqueta">{fill(room.code.shown, { t: row.title })}</p>
      <CodeBox code={code} room={room} />
      <p className="nota">{fill(room.code.chat, { code })}</p>
    </div>
  );
}

/**
 * What a world says under its name: where a world just landed came from;
 * nothing while an upload that stopped says why at the card's foot; else its state.
 */
function reasonOf(
  row: WorldRow,
  sent: TransferView | undefined,
  room: WorldsRoomMessages,
): string | null {
  const transfer = ofItself(sent);
  if (transfer?.state === 'landed' && row.status === 'stopped') return room.import.fromZip;
  const stuck = transfer?.state;
  if (stuck === 'cut' || stuck === 'stopped' || stuck === 'half' || stuck === 'failed') return null;
  return describeStatus(row, room.reasons);
}

/** A code for a world its machine will never make (refused, or its slot gone) is not shown. */
const codeOf = (transfer: TransferView | undefined): string | null =>
  transfer === undefined || transfer.version || (transfer.state === 'failed' && !transfer.retry)
    ? null
    : transfer.code;

/** A world's organization, its page, and what the house does with it: choose it, or assign it. */
function HomeLine({ row, placement }: { row: WorldRow; placement: PlacementView }) {
  const { words, homes } = placement;
  if (!placement.canPlace(row)) return null;
  const home = homes?.get(row.id) ?? null;
  return (
    <div className="casa" data-home-of={row.id} data-placed={home === null ? 'no' : 'yes'}>
      <label className="casa-elegir">
        <input
          type="checkbox"
          checked={placement.selected.has(row.id)}
          onChange={() => placement.onToggle(row)}
          data-metric="worlds-select"
        />
        <span className="visually-hidden">{fill(words.select, { w: row.title })}</span>
      </label>
      <p className="casa-nombre">
        <span className="etiqueta">{words.homeLabel}</span>
        <span data-home-name>{home === null ? words.unplaced : home.accountName}</span>
      </p>
      <div className="casa-botones">
        <button
          type="button"
          className="btn btn-fantasma btn-icono"
          aria-label={fill(words.assignLabel, { w: row.title })}
          data-tip={words.assign}
          onClick={() => placement.onAssign(row)}
          data-metric="worlds-assign"
        >
          <WorldGlyph name="user-plus" />
        </button>
        <a
          className="btn btn-fantasma"
          href={placement.pageHref(row.id)}
          data-metric="worlds-page-link"
        >
          {words.openPage}
        </a>
      </div>
    </div>
  );
}

export function WorldSheet({
  row,
  room,
  onClose,
  closeLabel,
  onAction,
  onCode,
  onRename,
  transfer,
  onTransfer,
  placement,
  release,
  versions,
}: {
  row: WorldRow;
  room: WorldsRoomMessages;
  onClose: () => void;
  closeLabel: string;
  onAction: ViewProps['onAction'];
  onCode: ViewProps['onCode'];
  onRename: ViewProps['onRename'];
  transfer: TransferView | undefined;
  onTransfer: ViewProps['onTransfer'];
  placement: ViewProps['placement'];
  release: ViewProps['release'];
  versions: ViewProps['versions'];
}) {
  const order = row.order;
  const place = rowPlace(row);
  const reason = reasonOf(row, transfer, room);
  const code = codeOf(transfer);
  return (
    <article
      className="mundo mundo-ficha"
      data-status={row.status}
      data-world-sheet={row.id}
      data-transfer={transfer?.state}
    >
      <div className="marco-caratula">
        <Cover src={rowCover(row, placement)} title={row.title} room={room} />
        <StatusPill row={row} room={room} transfer={transfer} />
        <button
          type="button"
          className="btn btn-fantasma btn-icono ficha-cerrar"
          aria-label={closeLabel}
          onClick={onClose}
          data-metric="worlds-sheet-close"
        >
          <WorldGlyph name="x" />
        </button>
      </div>
      <div className="cuerpo">
        <h2 tabIndex={-1} data-sheet-title>
          {row.title}
        </h2>
        <Badges row={row} room={room} />
        {reason !== null && <p className="motivo">{reason}</p>}
        {place && (
          <dl className="datos">
            <div>
              <dt className="etiqueta">{room.fields.address}</dt>
              <dd className="mono">{place.domain}</dd>
            </div>
            <div>
              <dt className="etiqueta">{room.fields.server}</dt>
              <dd className="mono">{place.server}</dd>
            </div>
            {order && (
              <div>
                <dt className="etiqueta">{room.fields.build}</dt>
                <dd className="mono" title={order.image}>
                  {engineVersion(order.image, release ?? null)}
                </dd>
              </div>
            )}
          </dl>
        )}
        {row.pin !== undefined && (
          <p className="nota" data-pinned={row.pin.image}>
            {fill(room.fleetEngine.cardPinned, { b: buildTag(row.pin.image), r: row.pin.reason })}
          </p>
        )}
        {versions !== undefined && (
          <WorldVersions row={row} room={room} view={versions} lang={pageLang()} />
        )}
        {placement !== undefined && <HomeLine row={row} placement={placement} />}
        {code !== null && <NewCode row={row} code={code} room={room} />}
        <CodeLine row={row} room={room} onCode={onCode} onRename={onRename} />
        <Foot
          row={row}
          room={room}
          onAction={onAction}
          transfer={transfer}
          onTransfer={onTransfer}
        />
      </div>
    </article>
  );
}

/** How many people are inside a world: the house's people glyph and the count, as a viewers mark reads. */
function PeopleInside({ count, list }: { count: number; list: ListHeadWords }) {
  return (
    <span className="mundo-dentro" title={fill(list.insideCount, { n: count })}>
      <WorldGlyph name="users" />
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{fill(list.insideCount, { n: count })}</span>
    </span>
  );
}

/** A world's short card: its state, its name, whose it is, where it runs and who is inside. A press opens its sheet. */
function WorldCard({
  row,
  room,
  transfer,
  placement,
  brief,
}: {
  row: WorldRow;
  room: WorldsRoomMessages;
  transfer: TransferView | undefined;
  placement: ViewProps['placement'];
  brief: BriefProps;
}) {
  const place = rowPlace(row);
  const inside = brief.inside.get(row.id) ?? null;
  const home = placement?.homes?.get(row.id)?.accountName ?? placement?.words.unplaced ?? null;
  return (
    <Card
      className="mundo-corto"
      size="short"
      data-status={row.status}
      data-world={row.id}
      data-transfer={transfer?.state}
      data-open={brief.openId === row.id ? '' : undefined}
      cover={<CardCover src={rowCover(row, placement)} name={row.title} />}
      marks={<StatusPill row={row} room={room} transfer={transfer} />}
      kind={home ?? ''}
      name={
        <button
          type="button"
          className="pieza-enlace mundo-abrir"
          aria-label={fill(brief.list.openSheet, { w: row.title })}
          aria-expanded={brief.openId === row.id}
          onClick={() => brief.onOpen(row)}
          data-metric="worlds-sheet-open"
        >
          {row.title}
        </button>
      }
      factIcon={<WorldGlyph name="buildings" />}
      fact={place?.server ?? '—'}
      foot={inside !== null ? <PeopleInside count={inside} list={brief.list} /> : undefined}
    />
  );
}

export function CardsView({
  rows,
  room,
  transfers,
  placement,
  brief,
}: Pick<ViewProps, 'rows' | 'room' | 'transfers' | 'placement'> & { readonly brief: BriefProps }) {
  return (
    <div className="rejilla">
      {rows.map((row) => (
        <WorldCard
          key={row.id}
          row={row}
          room={room}
          transfer={transfers?.get(row.id)}
          placement={placement}
          brief={brief}
        />
      ))}
    </div>
  );
}

export function ListView({
  rows,
  room,
  transfers,
  placement,
  brief,
  release,
}: Pick<ViewProps, 'rows' | 'room' | 'transfers' | 'placement' | 'release'> & {
  readonly brief: BriefProps;
}) {
  const heads = brief.list;
  // The head's names put the list in order, as on every list of the site.
  type SortKey = 'world' | 'state' | 'community' | 'server' | 'inside' | 'engine';
  const [sort, setSort] = useState<{ key: SortKey; down: boolean } | null>(null);
  const homeOf = (row: WorldRow): string | null =>
    placement?.homes?.get(row.id)?.accountName ?? null;
  const engineOf = (row: WorldRow): string | null =>
    row.order ? engineVersion(row.order.image, release ?? null) : null;
  const valueOf = (row: WorldRow, key: SortKey): OrderValue =>
    key === 'world'
      ? row.title
      : key === 'state'
        ? row.status
        : key === 'community'
          ? homeOf(row)
          : key === 'server'
            ? (rowPlace(row)?.server ?? null)
            : key === 'inside'
              ? (brief.inside.get(row.id) ?? null)
              : engineOf(row);
  const ordered = sort === null ? rows : inOrder(rows, (row) => valueOf(row, sort.key), sort.down);
  const columns: readonly (readonly [SortKey, string])[] = [
    ['world', room.fields.world],
    ['state', room.fields.state],
    ...(placement === undefined ? [] : [['community', heads.community] as const]),
    ['server', heads.server],
    ['inside', heads.inside],
    ['engine', heads.engine],
  ];
  /** The columns a phone has no room for. */
  const wide = (key: SortKey): string | undefined =>
    key === 'world' || key === 'state' ? undefined : 'solo-ancho';
  return (
    <div className="tabla-envoltura">
      <table>
        <thead>
          <tr>
            {placement !== undefined && <td />}
            {columns.map(([key, label]) => (
              <th
                key={key}
                scope="col"
                className={wide(key)}
                aria-sort={sort?.key === key ? (sort.down ? 'descending' : 'ascending') : undefined}
              >
                <button
                  type="button"
                  className="lista-orden"
                  onClick={() => setSort({ key, down: sort?.key === key && !sort.down })}
                  data-metric="worlds-sort"
                >
                  {label}
                </button>
              </th>
            ))}
            <th scope="col">
              <span className="visually-hidden">{room.actions.open}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((row) => {
            const place = rowPlace(row);
            const transfer = transfers?.get(row.id);
            const reason = reasonOf(row, transfer, room);
            const can = placement?.canPlace(row) === true;
            const home = homeOf(row);
            const inside = brief.inside.get(row.id) ?? null;
            return (
              <tr
                key={row.id}
                data-world={row.id}
                data-transfer={transfer?.state}
                data-open={brief.openId === row.id ? '' : undefined}
              >
                {placement !== undefined && (
                  <td className="elegir">
                    {can && (
                      <label className="casa-elegir">
                        <input
                          type="checkbox"
                          checked={placement.selected.has(row.id)}
                          onChange={() => placement.onToggle(row)}
                          data-metric="worlds-select"
                        />
                        <span className="visually-hidden">
                          {fill(placement.words.select, { w: row.title })}
                        </span>
                      </label>
                    )}
                  </td>
                )}
                <td>
                  <button
                    type="button"
                    className="mundo-abrir"
                    aria-label={fill(brief.list.openSheet, { w: row.title })}
                    aria-expanded={brief.openId === row.id}
                    onClick={() => brief.onOpen(row)}
                    data-metric="worlds-sheet-open"
                  >
                    {row.title}
                  </button>
                </td>
                <td title={reason ?? undefined}>
                  <StatusPill row={row} room={room} transfer={transfer} />
                </td>
                {placement !== undefined && (
                  <td
                    className="solo-ancho"
                    data-home-of={can ? row.id : undefined}
                    data-placed={home === null ? 'no' : 'yes'}
                  >
                    <span data-home-name>{home ?? placement.words.unplaced}</span>
                  </td>
                )}
                <td className="mono secundario solo-ancho">{place?.server ?? '—'}</td>
                <td className="solo-ancho">
                  {inside === null ? '—' : <PeopleInside count={inside} list={brief.list} />}
                </td>
                <td className="mono secundario solo-ancho" title={row.order?.image}>
                  {engineOf(row) ?? '—'}
                </td>
                <td className="fila-fin">
                  <button
                    type="button"
                    className="btn btn-fantasma btn-icono"
                    aria-label={fill(brief.list.openSheet, { w: row.title })}
                    onClick={() => brief.onOpen(row)}
                    data-metric="worlds-sheet-open"
                  >
                    <WorldGlyph name="dots-three" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
