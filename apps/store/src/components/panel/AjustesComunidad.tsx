/**
 * A community's settings, drawn: the list of sections, the inside of one, and
 * the sections that are not the panel's own editors. The list and the inside
 * are the React twins of components/piezas/AjustesLista.astro and
 * AjustesDentro.astro (same classes and words): which sections there are
 * depends on what the till lets the person do, so an island draws them and a
 * page never carries a section its reader may not open.
 *
 * What does not exist yet (notification choices, reports, who may come in,
 * bans, handing the community over) is drawn off: disabled fields and a
 * button that sends nothing and says so.
 */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { CommunitySettingsWords, SettingsSection } from '../../i18n/ajustes-comunidad';
import type { CommunityFaceWords } from '../../i18n/community-face';
import type { PeopleMessages } from '../../i18n/panel-people';
import { PIEZAS_UI } from '../../i18n/piezas';
import type { SaldoMessages } from '../../i18n/saldo';
import {
  loadInvitations,
  revokeInvitation,
  untilDate,
  type InvitationView,
} from '../../lib/invitation-client';
import { peopleAccess, removalOf } from '../../lib/panel-people';
import { Esqueleto } from '../chrome/Esqueleto';
import { drawDangerZone } from '../communities/danger-zone';
import { PanelGlyph } from './PanelGlyph';
import { PeopleNotices } from './PeopleBits';
import type { PeopleDesk } from './people-desk';

export const SETTINGS_ICONS = {
  invitar: 'share-network',
  notificaciones: 'bell',
  denunciar: 'warning',
  salir: 'sign-out',
  perfil: 'user-circle',
  secciones: 'squares-four',
  miembros: 'users-three',
  roles: 'shield-check',
  invitaciones: 'user-plus',
  acceso: 'key',
  normas: 'scroll',
  vetados: 'prohibit',
  registro: 'file-text',
  agente: 'robot',
  oraculos: 'eye',
  cerrar: 'lock-key',
} as const satisfies Readonly<Record<SettingsSection, string>>;

export interface SettingsGroup {
  readonly title?: string;
  readonly items: readonly SettingsSection[];
}

/** Follows a `#…` link so that `hashchange` always fires, the empty one («Volver») too. */
function follow(event: MouseEvent<HTMLAnchorElement>, hash: string): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  window.location.hash = hash;
}

/** The card of one section, copied from the ones the page carries inert (./PanelPage.astro). */
function SettingCard({ id, href }: { readonly id: SettingsSection; readonly href: string }) {
  const host = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    const cards = document.querySelector<HTMLTemplateElement>('template[data-settings-cards]');
    const card = cards?.content.querySelector(`[data-setting-card="${id}"] > .pz-puerta`);
    if (!host.current || !card) return;
    const copy = document.importNode(card, true) as HTMLElement;
    copy.querySelector('a')?.setAttribute('href', href);
    host.current.replaceChildren(copy);
  }, [id, href]);
  return <li ref={host} className="pz-item" />;
}

export function SettingsList({
  groups,
  hrefs = {},
}: {
  readonly groups: readonly SettingsGroup[];
  /** The sections that live on another page. */
  readonly hrefs?: Readonly<Partial<Record<SettingsSection, string>>>;
}) {
  return (
    <div className="ajustes-lista" data-settings-list>
      {groups.map((group) => (
        <section key={group.title ?? 'all'}>
          {group.title !== undefined && <h2>{group.title}</h2>}
          <ul className="pz-lista">
            {group.items.map((id) => (
              <SettingCard key={id} id={id} href={hrefs[id] ?? `#${id}`} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** One section open: «Volver», its emblem, name and line, and what it holds. */
export function SettingsInside({
  id,
  words,
  locale,
  back = '',
  bare = false,
  children,
}: {
  readonly id: SettingsSection;
  readonly words: CommunitySettingsWords;
  readonly locale: SupportedLocale;
  /** Where «Volver» goes: the list, or the section a role was opened from. */
  readonly back?: string;
  /** Without its own heading: the content brings one (a role's sheet). */
  readonly bare?: boolean;
  readonly children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [name, line] = words.sections[id];
  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [id, bare]);
  return (
    <section className="ajustes-dentro" aria-label={name} data-settings-open={id}>
      <a
        className="ajustes-volver"
        href={`#${back}`}
        onClick={(event) => follow(event, back)}
        data-metric="settings-back"
      >
        ‹ {PIEZAS_UI[locale].back}
      </a>
      {!bare && (
        <header className="ajustes-cabeza">
          <span className="ajustes-emblema" aria-hidden="true">
            <PanelGlyph name={SETTINGS_ICONS[id]} size={32} />
          </span>
          <h2 ref={heading} tabIndex={-1}>
            {name}
          </h2>
          <p>{line}</p>
        </header>
      )}
      <div className="ajustes-cuerpo">{children}</div>
    </section>
  );
}

/** An action that is not open yet (components/piezas/Proximamente.astro): it sends nothing. */
function Soon({
  locale,
  metric,
  children,
}: {
  readonly locale: SupportedLocale;
  readonly metric: string;
  readonly children: ReactNode;
}) {
  const id = useId();
  return (
    <span className="ajustes-pronto">
      <button
        type="button"
        className="btn btn-fantasma"
        aria-disabled="true"
        aria-describedby={id}
        data-metric={metric}
      >
        {children}
      </button>
      <small id={id}>{PIEZAS_UI[locale].soon}</small>
    </span>
  );
}

interface Common {
  readonly words: CommunitySettingsWords;
  readonly locale: SupportedLocale;
}

/** «Invitar»: the public link of the community, to copy. */
function Invite({ words, locale, cover }: Common & { readonly cover: string }) {
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const link = `${window.location.origin}${cover}`;
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      input.current?.select();
    }
  };
  return (
    <>
      <div className="gente-campo">
        <input
          ref={input}
          readOnly
          value={link}
          aria-label={words.sections.invitar[1]}
          data-metric="settings-invite-link"
        />
      </div>
      <div>
        <button
          type="button"
          className="btn btn-primario ajustes-boton"
          onClick={() => void copy()}
          data-metric="settings-invite-copy"
        >
          {words.copyLink}
        </button>
      </div>
      <p className="saldo-nota" role="status">
        {copied && PIEZAS_UI[locale].copied}
      </p>
    </>
  );
}

/** «Notificaciones»: what there will be to choose. No choice is kept yet, so none is shown as made. */
function Notifications({ words, locale }: Common) {
  return (
    <>
      <fieldset disabled>
        <legend className="sr-only">{words.sections.notificaciones[1]}</legend>
        {words.notices.map((notice) => (
          <label key={notice} className="ajustes-opcion">
            <input type="checkbox" data-metric="settings-notices-choice" />
            <span>{notice}</span>
          </label>
        ))}
      </fieldset>
      <Soon locale={locale} metric="settings-notices-save">
        {words.save}
      </Soon>
    </>
  );
}

/** «Denunciar»: nobody would read it yet, so nothing can be written in it. */
function Report({ words, locale }: Common) {
  const id = useId();
  return (
    <>
      <div className="gente-campo">
        <label htmlFor={`${id}-reason`}>{words.report.reason}</label>
        <input id={`${id}-reason`} disabled data-metric="settings-report-reason" />
      </div>
      <div className="gente-campo">
        <label htmlFor={`${id}-what`}>{words.report.what}</label>
        <textarea id={`${id}-what`} rows={5} disabled data-metric="settings-report-what" />
      </div>
      <p className="saldo-nota">{words.report.note}</p>
      <Soon locale={locale} metric="settings-report-send">
        {words.report.send}
      </Soon>
    </>
  );
}

/** «Salir»: the act the members' list has (./people-desk.ts), with its confirmation. */
export function Leave({
  desk,
  words,
  people,
  ui,
  home,
}: {
  readonly desk: PeopleDesk;
  readonly words: CommunitySettingsWords;
  readonly people: PeopleMessages;
  readonly ui: SaldoMessages;
  /** Where leaving lands: the panel's door. */
  readonly home: string;
}) {
  const [asking, setAsking] = useState(false);
  if (desk.sheet.at !== 'ready') return null;
  const { view, you } = desk.sheet;
  const me = view.members.find((member) => member.wallet.toLowerCase() === you?.toLowerCase());
  if (me === undefined) return null;
  const said = people.members;
  if (removalOf(peopleAccess(view, you), view, me) !== 'leave') {
    return <p className="saldo-nota">{words.leave.lastOwner}</p>;
  }
  const leave = async (): Promise<void> => {
    if (await desk.leave(me.wallet)) window.location.assign(home);
  };
  return (
    <>
      <p>{words.leave.text}</p>
      <PeopleNotices desk={desk} ui={ui} />
      {asking ? (
        <div className="saldo-confirmar" role="group" aria-label={said.leave} data-person-confirm>
          <p>{said.leaveConfirm}</p>
          <div className="saldo-botones">
            <button
              type="button"
              className="btn btn-destructivo ajustes-boton"
              disabled={desk.busy}
              onClick={() => void leave()}
              data-metric="settings-leave-confirm"
            >
              {said.leaveYes}
            </button>
            <button
              type="button"
              className="btn btn-silencioso ajustes-boton"
              onClick={() => setAsking(false)}
              data-metric="settings-leave-cancel"
            >
              {ui.panel.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div>
          <button
            type="button"
            className="btn btn-fantasma gente-peligro ajustes-boton"
            onClick={() => setAsking(true)}
            data-metric="settings-leave"
          >
            {said.leave}
          </button>
        </div>
      )}
    </>
  );
}

/** «Acceso»: the two ways in and the age. Neither is kept anywhere yet, so none is marked. */
export function Access({ words, locale }: Common) {
  const id = useId();
  return (
    <>
      <fieldset disabled>
        <legend>{words.access.who}</legend>
        {[words.access.open, words.access.closed].map(([name, line]) => (
          <label key={name} className="ajustes-opcion">
            <input type="radio" name={`${id}-who`} data-metric="settings-access-who" />
            <span>
              {name}
              <small>{line}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="gente-campo">
        <label htmlFor={`${id}-age`}>{words.access.minAge}</label>
        <input id={`${id}-age`} placeholder="—" disabled data-metric="settings-access-age" />
      </div>
      <Soon locale={locale} metric="settings-access-save">
        {words.save}
      </Soon>
    </>
  );
}

/**
 * «Invitaciones»: the only ones that exist are the house's, to run the
 * community, and only the house's session may read or withdraw them
 * (/api/admin/community-invitation); nobody else's browser asks for them.
 */
export function Invitations({
  words,
  locale,
  ui,
  community,
  house,
}: Common & {
  readonly ui: SaldoMessages;
  readonly community: string | undefined;
  readonly house: boolean;
}) {
  const asks = house && community !== undefined;
  const [list, setList] = useState<readonly InvitationView[] | null | 'loading'>(
    asks ? 'loading' : null,
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!asks) return;
    let current = true;
    void loadInvitations(fetch, community).then((read) => {
      if (!current) return;
      setList(read);
      setFailed(read === null);
    });
    return () => {
      current = false;
    };
  }, [asks, community]);

  const revoke = async (id: string): Promise<void> => {
    if (community === undefined) return;
    setBusy(true);
    const done = await revokeInvitation(fetch, id);
    if (done) setList(await loadInvitations(fetch, community));
    setFailed(!done);
    setBusy(false);
  };

  if (list === 'loading') return <Esqueleto forma="filas" cara={false} label={ui.loading} />;
  const [who, until, uses] = words.invitations.columns;
  return (
    <>
      {asks && <p className="saldo-nota">{words.invitations.note}</p>}
      <table className="ajustes-tabla" data-settings-invitations>
        <thead>
          <tr>
            <th scope="col">{who}</th>
            <th scope="col">{until}</th>
            <th scope="col">{uses}</th>
          </tr>
        </thead>
        <tbody>
          {(list === null || list.length === 0) && <EmptyRow columns={3} />}
          {list?.map((entry) => (
            <tr key={entry.id}>
              <th scope="row">{entry.email ?? '—'}</th>
              <td>{untilDate(entry.expiresAt, locale)}</td>
              <td>
                {entry.state === 'accepted' ? '1 / 1' : '0 / 1'}
                {entry.state === 'open' && (
                  <button
                    type="button"
                    className="btn btn-silencioso ajustes-boton"
                    disabled={busy}
                    onClick={() => void revoke(entry.id)}
                    data-metric="settings-invitation-revoke"
                  >
                    {words.invitations.revoke}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {failed && (
        <p className="saldo-nota" role="alert">
          {ui.failed}
        </p>
      )}
      <Soon locale={locale} metric="settings-invitation-create">
        {words.invitations.create}
      </Soon>
    </>
  );
}

function EmptyRow({ columns }: { readonly columns: number }) {
  return (
    <tr>
      {Array.from({ length: columns }, (_, at) => (
        <td key={at}>—</td>
      ))}
    </tr>
  );
}

/** «Vetados»: the permission exists, the ban does not: an empty table and nothing to press. */
export function Banned({ words, locale }: Common) {
  return (
    <>
      <table className="ajustes-tabla">
        <thead>
          <tr>
            {words.banned.columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <EmptyRow columns={3} />
        </tbody>
      </table>
      <p className="saldo-nota">{PIEZAS_UI[locale].soon}</p>
    </>
  );
}

/**
 * «Traspasar o cerrar»: handing over is not built. Closing is the cover's own
 * red zone (communities/danger-zone.ts: its steps, and the id typed again),
 * which only draws itself for an Oracle where the register can be written;
 * for anyone else, closing is drawn off.
 */
export function Closing({
  words,
  locale,
  community,
  house,
  faceWords,
  room,
}: Common & {
  readonly community: string | undefined;
  readonly house: boolean;
  readonly faceWords: CommunityFaceWords;
  /** Where the Oracle lands once an erased community leaves the register. */
  readonly room: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const box = host.current;
    if (!house || community === undefined || box === null) return;
    void drawDangerZone(box, community, faceWords, room, locale).then(() =>
      setDrawn(box.childElementCount > 0),
    );
    return () => box.replaceChildren();
  }, [house, community, faceWords, room, locale]);
  return (
    <>
      <Soon locale={locale} metric="settings-transfer">
        {words.close.transfer}
      </Soon>
      <div ref={host} className="cara" />
      {!drawn && (
        <Soon locale={locale} metric="settings-close">
          {words.close.close}
        </Soon>
      )}
    </>
  );
}

/** What a section anyone may open holds; null when it is not one of those. */
export function openSection(
  id: SettingsSection,
  common: Common,
  cover: string | undefined,
): ReactNode {
  if (id === 'invitar' && cover !== undefined) return <Invite {...common} cover={cover} />;
  if (id === 'notificaciones') return <Notifications {...common} />;
  if (id === 'denunciar') return <Report {...common} />;
  return null;
}
