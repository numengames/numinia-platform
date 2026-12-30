/**
 * «Ajustes» of a community: a list of sections and the inside of one, the
 * address holding which (`#roles`, `#roles/<id>`), so a link lands on it and
 * back returns to the last. Anyone gets what is theirs — share the link,
 * notifications, report, leave; whoever holds a permission also gets the
 * sections that permission opens, and only those. What each person may do is
 * the till's (lib/panel-people.ts reads it from the roles view), and the till
 * judges every change again.
 *
 * `#roles` also opens, read-only, for a member who may not change them: the
 * roles' own page already showed them that way.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { CommunitySettingsWords, SettingsSection } from '../../i18n/ajustes-comunidad';
import type { CommunityFaceWords } from '../../i18n/community-face';
import type { PanelMessages } from '../../i18n/panel';
import type { PanelSettingsMessages } from '../../i18n/panel-settings';
import type { PanelTermsMessages } from '../../i18n/panel-terms';
import type { PeopleMessages } from '../../i18n/panel-people';
import type { SaldoMessages } from '../../i18n/saldo';
import {
  fill,
  type DeskAccount,
  type DeskSettings,
  type DeskSettingsChange,
} from '../../lib/accounts';
import { PIECES, type BuiltPiece } from '../../lib/panel';
import { peopleAccess } from '../../lib/panel-people';
import {
  VOCABULARIES,
  formatUsdCents,
  isOn,
  isSwitchable,
  type HomePiece,
  type SwitchablePiece,
} from '../../lib/panel-settings';
import { loadSettings, saveSettings } from '../../lib/panel-settings-client';
import { Esqueleto, useAguanta } from '../chrome/Esqueleto';
import {
  Access,
  Banned,
  Closing,
  Invitations,
  Leave,
  SettingsInside,
  SettingsList,
  openSection,
  type SettingsGroup,
} from './AjustesComunidad';
import './ajustes-comunidad.css';
import { PanelCara } from './PanelCara';
import { PanelFrame, type PanelContext } from './PanelFrame';
import { PanelNormas } from './PanelNormas';
import { PanelRegistro } from './PanelRegistro';
import { PeopleRoles } from './PeopleRoles';
import { usePeopleDesk } from './people-desk';

type Read = { readonly at: 'loading' } | { readonly at: 'failed' } | { readonly at: 'ready' };
type Saving = 'idle' | 'saving' | 'saved' | 'failed';

// «Miembros» is one piece to whoever reads the settings: the older screen (members) goes
// with the one the menu opens (gente), switched together.
const BUILT = PIECES.filter(
  (piece): piece is Extract<(typeof PIECES)[number], { kind: 'built' }> =>
    piece.kind === 'built' && piece.id !== 'members',
);

/** A home's own pieces as its settings draw them (PanelPage reads them from src/data/casa/). */
export interface HomePieces {
  readonly community: string;
  readonly title: string;
  readonly note: string;
  readonly items: readonly {
    readonly id: HomePiece;
    readonly name: string;
    readonly icon:
      | 'squares-four'
      | 'desktop'
      | 'package'
      | 'key'
      | 'scroll'
      | 'share-network'
      | 'paw-print'
      | 'car';
    readonly href: string;
  }[];
}

/** What the island is handed by the page and every part of it reads. */
interface Shared {
  readonly locale: SupportedLocale;
  /** The panel's own words, before any preset. */
  readonly base: PanelMessages;
  readonly ui: PanelSettingsMessages;
  readonly words: CommunitySettingsWords;
  readonly saldo: SaldoMessages;
  readonly people: PeopleMessages;
  readonly faceWords: CommunityFaceWords;
  readonly terms: PanelTermsMessages;
  readonly termsVersion: string;
  /** The room of communities, under the visitor's locale: `<room><id>/` is a cover. */
  readonly room: string;
  /** The panel's door, where leaving lands. */
  readonly panelHref: string;
  /** Members, without its organization. */
  readonly membersHref: string;
}

/**
 * The settings the till keeps, in three sections: `secciones` (the pieces the
 * menu shows and the words of the panel), `agente`, and `oraculos` (how the
 * house comes in, text only: it is fixed during the alpha). A change waits
 * for «Guardar cambios» and goes in one ask.
 */
function Settings({
  org,
  panel,
  shared,
  part,
  home,
}: {
  readonly org: string;
  readonly panel: PanelContext;
  readonly shared: Shared;
  readonly part: 'secciones' | 'agente' | 'oraculos';
  /** The home's own pieces, when this organization is a home's. */
  readonly home: HomePieces | undefined;
}) {
  const { base, ui, words, locale } = shared;
  const { update } = panel;
  const [read, setRead] = useState<Read>({ at: 'loading' });
  const [mine, setMine] = useState<DeskSettings | null>(null);
  const [draft, setDraft] = useState<DeskSettingsChange>({});
  const [saving, setSaving] = useState<Saving>('idle');

  const load = useCallback(async (): Promise<void> => {
    setRead({ at: 'loading' });
    const settings = await loadSettings(fetch, org);
    setMine(settings);
    setRead(settings === null ? { at: 'failed' } : { at: 'ready' });
  }, [org]);

  useEffect(() => {
    void load();
  }, [load]);

  const espera = useAguanta(read.at === 'loading');
  if (read.at === 'loading' || espera) return <Esqueleto forma="panel" label={ui.loading} />;
  if (read.at === 'failed' || mine === null) {
    return (
      <div className="saldo-marco saldo-fallo" role="alert" data-settings-failed>
        <p>{base.desk.failed}</p>
        <div>
          <button
            type="button"
            className="btn btn-fantasma"
            onClick={() => void load()}
            data-metric="panel-settings-retry"
          >
            {base.desk.retry}
          </button>
        </div>
      </div>
    );
  }

  const save = async (): Promise<void> => {
    setSaving('saving');
    const saved = await saveSettings(fetch, org, draft);
    if (saved === null) return setSaving('failed');
    setMine(saved);
    setDraft({});
    update(saved);
    setSaving('saved');
  };
  const change = (next: DeskSettingsChange): void => {
    setSaving('idle');
    setDraft((now) => ({ ...now, ...next }));
  };

  const locked = !mine.mayEdit || saving === 'saving';
  const off = draft.off ?? mine.off;
  const vocabulary = draft.vocabulary ?? mine.vocabulary;
  const agentOn = draft.aiAgentEnabled ?? mine.aiAgent.enabled;
  const flip = (piece: BuiltPiece | SwitchablePiece): void => {
    const together: readonly string[] = piece === 'gente' ? ['gente', 'members'] : [piece];
    const rest = off.filter((candidate) => !together.includes(candidate));
    change({ off: isOn(piece, off) ? [...rest, ...together] : rest });
  };
  const pieceRow = (
    piece: BuiltPiece | SwitchablePiece,
    name: string,
    href?: string,
  ): ReactNode => {
    const on = isOn(piece, off);
    return (
      <tr key={piece} data-settings-piece={piece} data-on={on ? 'true' : 'false'}>
        <th scope="row">{href === undefined ? name : <a href={href}>{name}</a>}</th>
        <td>
          {isSwitchable(piece) ? (
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={fill(ui.pieces.switchLabel, { piece: name })}
              className="gente-interruptor"
              disabled={locked}
              onClick={() => flip(piece)}
              data-metric={`panel-settings-piece-${piece}`}
            />
          ) : (
            ui.pieces.always
          )}
        </td>
      </tr>
    );
  };
  const cap = formatUsdCents(mine.aiAgent.trialCapCents, locale);

  return (
    <div className="ajustes-cuerpo" data-settings data-state="ready">
      {!mine.mayEdit && (
        <p className="saldo-nota" data-settings-readonly>
          {ui.readOnly}
        </p>
      )}

      {part === 'secciones' && (
        <>
          <table className="ajustes-tabla">
            <thead>
              <tr>
                {words.parts.columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {BUILT.map((piece) => pieceRow(piece.id, panel.words.names[piece.id]))}
              {home?.items.map((piece) => pieceRow(piece.id, piece.name, piece.href))}
            </tbody>
          </table>
          <h3 className="ajustes-h2">{ui.words.title}</h3>
          <p className="saldo-nota">{ui.words.note}</p>
          <div className="gente-seg" role="group" aria-label={ui.words.label}>
            {VOCABULARIES.map((candidate) => (
              <button
                key={candidate}
                type="button"
                aria-pressed={vocabulary === candidate}
                disabled={locked}
                onClick={() => change({ vocabulary: candidate })}
                data-metric={`panel-settings-words-${candidate}`}
              >
                {ui.words.presets[candidate]}
              </button>
            ))}
          </div>
          <p className="saldo-nota" data-settings-now>
            {fill(ui.words.now, {
              venues: panel.words.names.venues,
              gatherings: panel.words.names.gatherings,
              owner: panel.words.standing.as.owner,
            })}
          </p>
        </>
      )}

      {part === 'agente' && (
        <>
          <table
            className="ajustes-tabla"
            data-settings-ai-agent
            data-ai-agent-enabled={mine.aiAgent.enabled ? 'true' : 'false'}
          >
            <tbody>
              <tr>
                <th scope="row">{words.agent.state}</th>
                <td>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={agentOn}
                    aria-label={ui.aiAgent.switchLabel}
                    className="gente-interruptor"
                    disabled={locked}
                    onClick={() => change({ aiAgentEnabled: !agentOn })}
                    data-metric="panel-settings-ai-agent-toggle"
                  />
                </td>
              </tr>
              <tr>
                <th scope="row">{words.agent.model}</th>
                <td>{mine.aiAgent.model}</td>
              </tr>
              <tr>
                <th scope="row">{words.agent.cap}</th>
                <td>{cap}</td>
              </tr>
            </tbody>
          </table>
          <p className="saldo-nota" data-ai-agent-spend>
            {mine.aiAgent.spentCents >= mine.aiAgent.trialCapCents
              ? fill(ui.aiAgent.exhausted, { cap })
              : fill(ui.aiAgent.remaining, {
                  left: formatUsdCents(
                    mine.aiAgent.trialCapCents - mine.aiAgent.spentCents,
                    locale,
                  ),
                  cap,
                })}
          </p>
          <p className="saldo-nota">{ui.aiAgent.note}</p>
        </>
      )}

      {part === 'oraculos' && (
        <div className="ajustes-cuerpo" data-settings-house>
          <p>{ui.house.text}</p>
          <p className="saldo-nota">{ui.house.alpha}</p>
        </div>
      )}

      {part !== 'oraculos' && mine.mayEdit && (
        <div>
          <button
            type="button"
            className="btn btn-primario ajustes-boton"
            disabled={locked || Object.keys(draft).length === 0}
            onClick={() => void save()}
            data-metric="settings-save"
          >
            {words.save}
          </button>
        </div>
      )}
      <p className="saldo-nota" role="status" data-settings-status={saving}>
        {saving === 'saving' && ui.saving}
        {saving === 'saved' && ui.saved}
        {saving === 'failed' && ui.failed}
      </p>
    </div>
  );
}

interface Open {
  readonly id: string;
  readonly role: string | null;
}

/** The section the address names, and the role inside «Roles»; the earlier `#general` still lands. */
function sectionOf(hash: string): Open {
  const [id = '', role] = hash.replace(/^#/, '').split('/');
  return { id: id === 'general' ? 'secciones' : id, role: role ? role : null };
}

function useSection(): Open {
  const [open, setOpen] = useState<Open>({ id: '', role: null });
  useEffect(() => {
    const read = (): void => setOpen(sectionOf(window.location.hash));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return open;
}

/** The settings of someone outside the community: its link, notifications, report. */
function Visitor({ community, shared }: { readonly community: string; readonly shared: Shared }) {
  const { words, locale } = shared;
  const open = useSection();
  const items = ['invitar', 'notificaciones', 'denunciar'] as const;
  const id = items.find((item) => item === open.id);
  return (
    <div className="ajustes-com" data-settings-for="visitor">
      {id === undefined ? (
        <SettingsList groups={[{ items }]} />
      ) : (
        <SettingsInside id={id} words={words} locale={locale}>
          {openSection(id, { words, locale }, `${shared.room}${community}/`)}
        </SettingsInside>
      )}
    </div>
  );
}

type Shown = readonly [section: SettingsSection, shown: boolean];
const only = (entries: readonly Shown[]): readonly SettingsSection[] =>
  entries.filter(([, shown]) => shown).map(([id]) => id);

/** Any of these opens «Miembros» with something to do in it. */
const PEOPLE_ACTS = [
  'manage-roles',
  'invite-members',
  'remove-members',
  'ban-members',
  'mute-members',
];
/** Rows that lead to another page: they have no inside here. */
const ELSEWHERE: readonly SettingsSection[] = ['perfil', 'miembros'];

/** The settings of someone in the community, or of an Oracle: by what the till lets them do. */
function Community({
  org,
  panel,
  shared,
  community,
  home,
}: {
  readonly org: string;
  readonly panel: PanelContext;
  readonly shared: Shared;
  readonly community: string | undefined;
  readonly home: HomePieces | undefined;
}) {
  const { words, locale, saldo, people } = shared;
  const desk = usePeopleDesk(org, saldo, people, locale);
  const open = useSection();
  const { sheet, refresh } = desk;
  const house = sheet.at === 'ready' && sheet.view.as === 'house';
  const may = new Set<string>(
    sheet.at === 'ready' ? peopleAccess(sheet.view, sheet.you).access.permissions : [],
  );
  const manages = may.has('manage-organization');

  const managing: readonly SettingsGroup[] = [
    {
      title: words.groups.community,
      items: only([
        ['perfil', manages && community !== undefined],
        ['secciones', manages],
      ]),
    },
    {
      title: words.groups.people,
      items: only([
        ['miembros', PEOPLE_ACTS.some((act) => may.has(act))],
        ['roles', may.has('manage-roles')],
        ['invitaciones', may.has('invite-members')],
        ['acceso', manages],
      ]),
    },
    {
      title: words.groups.living,
      items: only([
        ['normas', may.has('administrator')],
        ['vetados', may.has('ban-members')],
        ['registro', may.has('view-organization-log')],
      ]),
    },
    {
      title: words.groups.advanced,
      items: only([
        ['agente', manages],
        ['oraculos', manages],
        ['cerrar', house || may.has('manage-owners')],
      ]),
    },
  ].filter((group) => group.items.length > 0);
  const runs = managing.length > 0;
  const own: SettingsGroup = runs
    ? { title: words.groups.you, items: ['notificaciones', 'salir'] }
    : {
        items: only([
          ['invitar', community !== undefined],
          // With no public page, this is the only place a member can read the rules.
          ['normas', community === undefined],
          ['notificaciones', true],
          ['denunciar', true],
          ['salir', sheet.at === 'ready'],
        ]),
      };
  const groups = house ? managing : [own, ...managing];

  // The section head's phrase is the one of whoever looks.
  const phrase = runs ? words.phraseRuns : words.phrase;
  useEffect(() => {
    const line = document.querySelector('[data-cab-phrase]');
    if (line !== null) line.textContent = phrase;
  }, [phrase]);

  // The roles and the rules also open, read-only, for a member who may not change them.
  const openable: readonly SettingsSection[] = [
    ...groups.flatMap((group) => group.items),
    'roles',
    'normas',
  ];
  const id = openable.find((item) => item === open.id && !ELSEWHERE.includes(item));

  // Back from the roles: they may have changed what the person may do.
  const [visited, setVisited] = useState(false);
  useEffect(() => {
    if (id === 'roles') setVisited(true);
    else if (visited) {
      setVisited(false);
      void refresh();
    }
  }, [id, visited, refresh]);

  if (sheet.at === 'loading') return <Esqueleto forma="panel" label={shared.ui.loading} />;
  const who = house ? 'house' : runs ? 'runs' : 'member';

  if (id === undefined) {
    return (
      <div className="ajustes-com" data-settings-for={who}>
        <SettingsList
          groups={groups}
          hrefs={{
            perfil: `${shared.room}${community ?? ''}/#editar`,
            miembros: community
              ? `${shared.room}${community}/miembros/`
              : `${shared.membersHref}?org=${encodeURIComponent(org)}`,
          }}
        />
        {sheet.at === 'failed' && (
          <div className="saldo-marco saldo-fallo" role="alert">
            <p>{sheet.text}</p>
            <div>
              <button
                type="button"
                className="btn btn-fantasma"
                onClick={() => void desk.reload()}
                data-metric="panel-people-retry"
              >
                {saldo.retry}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const common = { words, locale };
  const inside = (): ReactNode => {
    switch (id) {
      case 'salir':
        return (
          <Leave desk={desk} words={words} people={people} ui={saldo} home={shared.panelHref} />
        );
      case 'secciones':
      case 'agente':
      case 'oraculos':
        return <Settings org={org} panel={panel} shared={shared} part={id} home={home} />;
      case 'roles':
        return (
          <PeopleRoles
            org={org}
            locale={locale}
            ui={saldo}
            words={people}
            step={{
              role: open.role,
              open: (role) => {
                window.location.hash = role === null ? 'roles' : `roles/${role}`;
              },
            }}
          />
        );
      case 'invitaciones':
        return <Invitations {...common} ui={saldo} community={community} house={house} />;
      case 'acceso':
        return <Access {...common} />;
      case 'normas':
        return (
          <PanelNormas
            org={org}
            ui={shared.terms}
            locale={locale}
            termsVersion={shared.termsVersion}
          />
        );
      case 'vetados':
        return <Banned {...common} />;
      case 'registro':
        return <PanelRegistro org={org} locale={locale} ui={saldo} columns={words.log.columns} />;
      case 'cerrar':
        return (
          <Closing
            {...common}
            community={community}
            house={house}
            faceWords={shared.faceWords}
            room={shared.room}
          />
        );
      default:
        return openSection(
          id,
          common,
          community === undefined ? undefined : `${shared.room}${community}/`,
        );
    }
  };
  const inRole = id === 'roles' && open.role !== null;
  return (
    <div className="ajustes-com" data-settings-for={who}>
      <SettingsInside
        id={id}
        words={words}
        locale={locale}
        back={inRole ? 'roles' : ''}
        bare={inRole}
      >
        {inside()}
      </SettingsInside>
    </div>
  );
}

export function PanelAjustes({
  signIn,
  saldoHref,
  homes = {},
  communities,
  ...shared
}: Shared & {
  readonly signIn: string;
  readonly saldoHref: string;
  /** The homes on this machine, by their organization: their own pieces. */
  readonly homes?: Readonly<Record<string, HomePieces>>;
  /** `{ accountId: communityId }`, only the communities the site already shows. */
  readonly communities: Readonly<Record<string, string>>;
}) {
  return (
    <PanelFrame
      locale={shared.locale}
      face="settings"
      words={shared.base}
      signIn={signIn}
      saldoHref={saldoHref}
      communities={communities}
      visitor={(org) => {
        const community =
          communities[org] ?? (Object.values(communities).includes(org) ? org : undefined);
        return community === undefined ? null : <Visitor community={community} shared={shared} />;
      }}
      elsewhere={(org) => {
        const home = homes[org];
        return home === undefined ? null : (
          <PanelCara community={home.community} ui={shared.faceWords} locale={shared.locale} />
        );
      }}
    >
      {(team: DeskAccount, panel) => (
        <Community
          key={team.id}
          org={team.id}
          panel={panel}
          shared={shared}
          community={communities[team.id]}
          home={homes[team.id]}
        />
      )}
    </PanelFrame>
  );
}
