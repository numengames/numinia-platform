/**
 * What a member may do on the members list: the requests to enter, adding a person, connecting an AI
 * and, on each person's sheet, giving and taking roles, taking them out or leaving. The same till calls
 * as the panel's members screen (../panel/people-desk.ts): the till decides on every write, and what
 * the person cannot do is not drawn. The page's script (MiembrosPage.astro) says which face shows.
 */
import { lazy, Suspense, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import type { Rank, SupportedLocale } from '@numinia/domain';
import type { CommunityRequestsMessages } from '../../i18n/community-requests';
import type { MiembrosWords } from '../../i18n/miembros';
import type { PeopleMessages } from '../../i18n/panel-people';
import type { SaldoMessages } from '../../i18n/saldo';
import { fill, shortWallet, type DeskMemberDetail, type DeskRoles } from '../../lib/accounts';
import { jsonOf } from '../../lib/json-body';
import {
  copyWords,
  monthOf,
  peopleAccess,
  readRanks,
  removalOf,
  rolesToGive,
  shownOf,
} from '../../lib/panel-people';
import { usePeopleDesk } from '../panel/people-desk';
import { HouseStrip, PeopleNotices, RoleDot, whoOf } from '../panel/PeopleBits';
import { PeopleGlyph } from '../panel/PeopleGlyph';
import { PeopleRequests } from '../panel/PeopleRequests';
import { WalletSuggest } from '../panel/WalletSuggest';
import { paintAgents, paintPeople } from './miembros-lista';
import '../saldo/saldo.css';
import '../panel/panel.css';

const MiembrosIA = lazy(() => import('./MiembrosIA').then((m) => ({ default: m.MiembrosIA })));

const WALLET = /^0x[0-9a-f]{40}$/;

const rootOf = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-miembros]');

function runsIt(member: DeskMemberDetail, view: DeskRoles): boolean {
  return (
    member.owner ||
    view.roles.some(
      (role) => member.roleIds.includes(role.id) && role.permissions.includes('administrator'),
    )
  );
}

export interface MiembrosMesaProps {
  readonly org: string;
  readonly community: string;
  readonly locale: SupportedLocale;
  readonly words: MiembrosWords;
  readonly soon: string;
  readonly close: string;
  readonly ui: SaldoMessages;
  readonly people: PeopleMessages;
  readonly requests: CommunityRequestsMessages['list'];
}

export function MiembrosMesa({
  org,
  community,
  locale,
  words,
  soon,
  close,
  ui,
  people: said,
  requests,
}: MiembrosMesaProps) {
  const desk = usePeopleDesk(org, ui, said, locale);
  const [face, setFace] = useState('list');
  const [open, setOpen] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [bad, setBad] = useState(false);
  const shorts = useRef<ReadonlyMap<string, string>>(new Map());
  const view = desk.sheet.at === 'ready' ? desk.sheet.view : null;
  const you = desk.sheet.at === 'ready' ? desk.sheet.you : null;

  useEffect(() => {
    const root = rootOf();
    if (root === null) return undefined;
    const turn = (event: Event): void => setFace((event as CustomEvent<string>).detail);
    const press = (event: Event): void =>
      setOpen(shorts.current.get((event as CustomEvent<string>).detail) ?? null);
    root.addEventListener('members:face', turn);
    root.addEventListener('members:open', press);
    return () => {
      root.removeEventListener('members:face', turn);
      root.removeEventListener('members:open', press);
    };
  }, []);

  useEffect(() => {
    const root = rootOf();
    if (view === null || root === null) return undefined;
    let current = true;
    const { permissions } = peopleAccess(view, you).access;
    const person = permissions.includes('invite-members');
    root.toggleAttribute('data-may-person', person);
    root.toggleAttribute('data-may-add', person || permissions.includes('manage-roles'));
    const alone = root.querySelector<HTMLElement>('[data-members-alone]');
    if (alone) alone.hidden = !person || view.members.length > 1;
    void paintPeople(
      community,
      locale,
      words,
      view.members.map((member) => ({
        short: shortWallet(member.wallet),
        ...shownOf(member),
        runs: runsIt(member, view),
        role: view.roles
          .filter((role) => member.roleIds.includes(role.id))
          .map((role) => role.name)
          .join(', '),
        since: member.addedAt,
      })),
    ).then((ids) => {
      if (!current) return;
      shorts.current = ids;
      root.setAttribute('data-ready', '');
      root.dispatchEvent(new Event('members:painted'));
    });
    return () => {
      current = false;
    };
  }, [view, community, locale, words]);

  // The connected AIs, to whoever the till lets list them: asked again on coming back to the list.
  const listed = view !== null && face === 'list';
  useEffect(() => {
    if (listed) void paintAgents(org, locale, words);
  }, [listed, org, locale, words]);

  if (view === null) {
    return desk.sheet.at === 'failed' ? (
      <p className="saldo-nota" role="alert">
        {desk.sheet.text}{' '}
        <button
          type="button"
          className="btn btn-fantasma"
          onClick={() => void desk.reload()}
          data-metric="members-retry"
        >
          {ui.retry}
        </button>
      </p>
    ) : null;
  }

  const access = peopleAccess(view, you);
  const { permissions } = access.access;
  const member = view.members.find((entry) => shortWallet(entry.wallet) === open) ?? null;

  const add = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const wallet = typed.trim().toLowerCase();
    if (!WALLET.test(wallet)) return setBad(true);
    setBad(false);
    if ((await desk.act({ action: 'set-member', wallet, role: 'member' })) === null) return;
    setTyped('');
    rootOf()?.dispatchEvent(new CustomEvent('members:go', { detail: 'list' }));
  };

  return (
    <div className="saldo-panel gente" data-people-members>
      {view.as === 'house' && face === 'list' && <HouseStrip ui={ui} />}
      {member === null && <PeopleNotices desk={desk} ui={ui} />}
      {face === 'list' && (view.as !== 'member' || permissions.includes('administrator')) && (
        <PeopleRequests
          community={community}
          locale={locale}
          words={requests}
          ui={ui}
          onAccepted={() => void desk.refresh()}
        />
      )}
      {face === 'person' && permissions.includes('invite-members') && (
        <form className="gente-anadir" onSubmit={(event) => void add(event)} data-people-add>
          <h2>{words.personTitle}</h2>
          <label htmlFor="gente-cartera">{said.members.addLabel}</label>
          <div className="saldo-linea-form">
            <WalletSuggest locale={locale} value={typed} bad={bad} onChange={setTyped} />
            <button
              type="submit"
              className="btn btn-primario"
              disabled={desk.busy}
              data-metric="panel-member-add-save"
            >
              {said.members.addSave}
            </button>
            {bad && (
              <p className="saldo-mal" id="gente-cartera-mal" role="alert">
                {said.members.addBad}
              </p>
            )}
          </div>
        </form>
      )}
      {face === 'ai' && (
        <Suspense fallback={<p role="status">{ui.loading}</p>}>
          <MiembrosIA org={org} community={community} locale={locale} ui={ui} people={said} />
        </Suspense>
      )}
      {member !== null && (
        <Sheet
          key={member.wallet}
          {...{ org, locale, words, soon, close, ui, said, desk, view, member }}
          removal={removalOf(access, view, member)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function Sheet({
  org,
  locale,
  words,
  soon,
  close,
  ui,
  said,
  desk,
  view,
  member,
  removal,
  onClose,
}: Pick<MiembrosMesaProps, 'org' | 'locale' | 'words' | 'soon' | 'close' | 'ui'> & {
  readonly said: PeopleMessages;
  readonly desk: ReturnType<typeof usePeopleDesk>;
  readonly view: DeskRoles;
  readonly member: DeskMemberDetail;
  readonly removal: 'leave' | 'remove' | null;
  readonly onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [rank, setRank] = useState<Rank | null>(null);
  const [asking, setAsking] = useState(false);
  const free = rolesToGive(member, view.roles);
  const [chosen, setChosen] = useState('');
  const { name, face } = shownOf(member);
  const who = whoOf(member);
  const { wallet } = member;
  const picked = free.some((role) => role.id === chosen) ? chosen : (free[0]?.id ?? '');

  useEffect(() => {
    if (box.current?.open === false) box.current.showModal();
  }, []);
  useEffect(() => {
    let wanted = true;
    void fetch(`/api/saldo/ranks?cuenta=${encodeURIComponent(org)}`, {
      headers: { accept: 'application/json' },
    })
      .then(async (response) => readRanks(await jsonOf(response)))
      .then((ranks) => {
        if (wanted) setRank(ranks?.[wallet.toLowerCase()] ?? null);
      })
      .catch(() => undefined);
    return () => {
      wanted = false;
    };
  }, [org, wallet]);

  const remove = async (): Promise<void> => {
    if (removal === 'leave') {
      if (await desk.leave(wallet)) window.location.assign(rootOf()?.dataset['cover'] ?? '/');
      return;
    }
    if ((await desk.act({ action: 'remove-member', wallet })) !== null) onClose();
  };
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(wallet);
      desk.say({ tone: 'status', text: copyWords(said.members, wallet).done });
    } catch {
      desk.say({ tone: 'status', text: fill(copyWords(said.members, wallet).failed, { wallet }) });
    }
  };

  return (
    <dialog
      ref={box}
      className="miembros-ficha"
      aria-labelledby="miembros-ficha-t"
      onClose={onClose}
      data-member-sheet
    >
      <header>
        <span className="miembros-retrato" aria-hidden="true">
          {face === null ? (
            name === null ? (
              <PeopleGlyph name="user" size={32} />
            ) : (
              Array.from(name)[0]
            )
          ) : (
            <img src={face} alt="" width={80} height={80} />
          )}
        </span>
        <h2 id="miembros-ficha-t">{name ?? shortWallet(wallet)}</h2>
        <button
          type="button"
          className="btn btn-silencioso"
          aria-label={close}
          onClick={() => box.current?.close()}
          data-metric="members-sheet-close"
        >
          <PeopleGlyph name="x" size={20} />
        </button>
      </header>
      <PeopleNotices desk={desk} ui={ui} />
      <dl>
        <dt>{words.role}</dt>
        <dd className="gente-roles">
          {runsIt(member, view) && <span>{words.runs}</span>}
          {view.roles
            .filter((role) => member.roleIds.includes(role.id))
            .map((role) => (
              <span key={role.id} className="saldo-chip gente-chip">
                <RoleDot color={role.color} />
                {role.name}
                {member.assignable.includes(role.id) && (
                  <button
                    type="button"
                    className="gente-chip-x"
                    disabled={desk.busy}
                    aria-label={fill(ui.panel.take, { role: role.name, who })}
                    onClick={() => void desk.act({ action: 'take-role', wallet, roleId: role.id })}
                    data-metric="panel-member-role-take"
                  >
                    <PeopleGlyph name="x" size={12} />
                  </button>
                )}
              </span>
            ))}
          {!member.owner && member.roleIds.length === 0 && <span>{words.noRole}</span>}
        </dd>
        <dt>{said.members.columns.rank}</dt>
        <dd>{rank === null ? '—' : said.members.ranks[rank]}</dd>
        <dt>{words.since}</dt>
        <dd>{monthOf(member.addedAt, locale) ?? '—'}</dd>
      </dl>
      {free.length > 0 && (
        <p className="gente-dar">
          <select
            aria-label={fill(ui.panel.giveLabel, { who })}
            value={picked}
            onChange={(event) => setChosen(event.target.value)}
            data-metric="panel-member-role-choose"
          >
            {free.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-fantasma"
            disabled={desk.busy}
            onClick={() => void desk.act({ action: 'give-role', wallet, roleId: picked })}
            data-metric="panel-member-role-give"
          >
            {ui.panel.give}
          </button>
        </p>
      )}
      {asking && removal !== null ? (
        <div className="saldo-confirmar" role="group" data-person-confirm>
          <p>
            {removal === 'leave'
              ? said.members.leaveConfirm
              : fill(said.members.removeConfirm, { who })}
          </p>
          <div className="miembros-hacer">
            <button
              type="button"
              className="btn btn-destructivo"
              disabled={desk.busy}
              onClick={() => void remove()}
              data-metric="panel-member-remove-confirm"
            >
              {removal === 'leave' ? said.members.leaveYes : said.members.removeYes}
            </button>
            <button
              type="button"
              className="btn btn-silencioso"
              onClick={() => setAsking(false)}
              data-metric="panel-member-remove-cancel"
            >
              {ui.panel.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="miembros-hacer">
          <button
            type="button"
            className="btn btn-fantasma"
            onClick={() => void copy()}
            data-metric="panel-member-copy"
          >
            {copyWords(said.members, wallet).act}
          </button>
          {removal !== null && (
            <button
              type="button"
              className="btn btn-fantasma gente-peligro"
              onClick={() => setAsking(true)}
              data-metric="panel-member-remove"
            >
              {removal === 'leave' ? said.members.leave : said.members.remove}
            </button>
          )}
          {removal === 'remove' && (
            <span className="miembros-pronto">
              <button
                type="button"
                className="btn btn-fantasma"
                aria-disabled="true"
                aria-describedby="miembros-veto"
                data-metric="members-ban"
              >
                {words.ban}
              </button>
              <small id="miembros-veto">{soon}</small>
            </span>
          )}
        </div>
      )}
    </dialog>
  );
}
