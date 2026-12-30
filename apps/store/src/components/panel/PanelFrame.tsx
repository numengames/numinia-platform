/**
 * «El panel» (the island): an organization's panel around one screen — the
 * organization's switcher, the rail of pieces and, beside them, the screen
 * of the piece the page is. The page is static; what belongs to the person
 * comes from /api/saldo, which reads the session and asks the till, so
 * nothing is made up here.
 *
 * The organization is the address's `?org=<account id>` (lib/panel.ts): no
 * storage, so a link carries the choice, and every link of the rail keeps
 * it. One organization: it is shown; several: a labelled <select> changes
 * the address; none: a sentence and the way to Saldo, where one is created;
 * signed out: the usual sign-in card.
 *
 * The rail is drawn here, but the Oracle's rooms keep the page-wide mark
 * the chrome paints (`data-session-ranks="oracle" hidden`, TopBar's one
 * session read): that zone is rendered in every state, at the same place,
 * so it is never mounted after the chrome has painted and left hidden.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { PanelMessages } from '../../i18n/panel';
import { forgetSaldoRead, readSaldoOnce } from '../../lib/saldo-once';
import { fill, readOverview, type DeskAccount, type DeskSettings } from '../../lib/accounts';
import {
  RAIL,
  railOf,
  chooseTeam,
  initialsOf,
  orgFromSearch,
  ownCommunitiesHref,
  railHref,
  searchWithOrg,
  runsCommunity,
  type BuiltPiece,
} from '../../lib/panel';
import { DEFAULT_VOCABULARY, isOn, withVocabulary } from '../../lib/panel-settings';
import { loadSettings, saveSettings } from '../../lib/panel-settings-client';
import { Esqueleto } from '../chrome/Esqueleto';
import { PanelGlyph } from './PanelGlyph';

type Phase =
  | { readonly at: 'loading' }
  | { readonly at: 'signed-out' }
  | { readonly at: 'not-bound' }
  | { readonly at: 'failed' }
  | { readonly at: 'ready'; readonly teams: readonly DeskAccount[] };

/** What the page is showing, as the stylesheet and the tests read it. */
type State = 'loading' | 'signed-out' | 'not-bound' | 'failed' | 'empty' | 'elsewhere' | 'ready';

/**
 * What the frame knows about the organization shown, handed to its screen:
 * the words under its preset (the ONE lookup, lib/panel-settings.ts), the
 * pieces it switched off, its settings once the till said them (null before,
 * or when it did not: today's defaults stand) and how a screen replaces them.
 */
export interface PanelContext {
  readonly words: PanelMessages;
  readonly off: readonly string[];
  readonly settings: DeskSettings | null;
  readonly update: (settings: DeskSettings) => void;
  /**
   * Where a screen puts its one action beside the title (a portal target, only
   * on the faces that ask for it; null before the page has drawn it).
   */
  readonly titleSlot: HTMLElement | null;
}

export interface PanelFrameProps {
  readonly locale: SupportedLocale;
  /** The screen this page is. */
  readonly face: BuiltPiece;
  readonly words: PanelMessages;
  /** The door, coming back to this very screen. */
  readonly signIn: string;
  /** Where an organization is created (Saldo), under the visitor's locale. */
  readonly saldoHref: string;
  /** The screen, for the organization shown (a new organization remounts it). */
  readonly children?: (team: DeskAccount, panel: PanelContext) => ReactNode;
  /**
   * Drawn under the «not among the ones you carry» note, for the address's organization: a piece
   * the house may still use there (the cover's editor, which the server lets the house write).
   * It draws nothing for someone who may not.
   */
  readonly elsewhere?: (org: string) => ReactNode;
  /**
   * What someone outside the organization sees instead of the notes (signed out, none, not
   * theirs): null keeps the note.
   */
  readonly visitor?: (org: string) => ReactNode;
  /**
   * `{ accountId: communityId }`: the address may name the community instead of its account. It
   * only chooses among the person's own organizations, as the account does.
   */
  readonly communities?: Readonly<Record<string, string>>;
  /** Always drawn below the screen, whatever the state: the Summary's cards. */
  readonly footer?: (
    shown: { readonly org: string | null; readonly ready: boolean } & Pick<
      PanelContext,
      'words' | 'off'
    >,
  ) => ReactNode;
}

/** A piece the community switched off, reached by its address: said plainly, and the way to turn it on. */
function OffNotice({
  piece,
  words,
  settings,
  onTurnOn,
}: {
  readonly piece: BuiltPiece;
  readonly words: PanelMessages;
  readonly settings: DeskSettings;
  readonly onTurnOn: () => Promise<boolean>;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="saldo-marco" data-piece-off={piece}>
      <h2>{words.off.title}</h2>
      <p>{fill(words.off.text, { piece: words.names[piece] })}</p>
      {settings.mayEdit ? (
        <div>
          <button
            type="button"
            className="btn btn-primario"
            onClick={() => {
              setFailed(false);
              void onTurnOn().then((done) => setFailed(!done));
            }}
            data-metric="panel-piece-turn-on"
          >
            {words.off.turnOn}
          </button>
        </div>
      ) : (
        <p className="saldo-nota">{words.off.noRight}</p>
      )}
      {failed && (
        <p className="saldo-nota" role="alert">
          {words.off.failed}
        </p>
      )}
    </div>
  );
}

export function PanelFrame({
  locale,
  face,
  words,
  signIn,
  saldoHref,
  children,
  elsewhere,
  visitor,
  communities,
  footer,
}: PanelFrameProps) {
  const [phase, setPhase] = useState<Phase>({ at: 'loading' });
  // Read from the address after hydration, never in the initial state: the page is prerendered.
  const [wanted, setWanted] = useState<string | null>(null);
  const [settings, setSettings] = useState<DeskSettings | null>(null);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const loadOverview = useCallback(async (): Promise<void> => {
    try {
      const answer = await readSaldoOnce((input, init) => fetch(input, init));
      if (answer.status === 401) return setPhase({ at: 'signed-out' });
      if (answer.status === 503) return setPhase({ at: 'not-bound' });
      const accounts = answer.status === 200 ? readOverview(answer.body) : null;
      if (accounts === null) return setPhase({ at: 'failed' });
      setPhase({ at: 'ready', teams: accounts.filter((account) => account.kind === 'team') });
    } catch {
      setPhase({ at: 'failed' });
    }
  }, []);

  useEffect(() => {
    const read = (): void => setWanted(orgFromSearch(window.location.search));
    read();
    window.addEventListener('popstate', read);
    void loadOverview();
    return () => window.removeEventListener('popstate', read);
  }, [loadOverview]);

  // The phone's rail is a strip: bring the current piece into view inside it, and
  // fade an edge only where something hides behind it (what the LAP's rail does).
  useEffect(() => {
    const strip = list.current;
    const nav = strip?.closest('nav');
    if (!strip || !nav) return;
    const fades = (): void => {
      const room = strip.scrollWidth - strip.clientWidth;
      nav.toggleAttribute('data-fade-left', room > 0 && strip.scrollLeft > 4);
      nav.toggleAttribute('data-fade-right', room > 0 && strip.scrollLeft < room - 4);
    };
    const here = strip.querySelector<HTMLElement>('a[aria-current="page"]');
    if (here && strip.scrollWidth > strip.clientWidth) {
      strip.scrollLeft = here.offsetLeft - (strip.clientWidth - here.offsetWidth) / 2;
    }
    fades();
    strip.addEventListener('scroll', fades, { passive: true });
    window.addEventListener('resize', fades, { passive: true });
    return () => {
      strip.removeEventListener('scroll', fades);
      window.removeEventListener('resize', fades);
    };
  }, []);

  const teams = phase.at === 'ready' ? phase.teams : [];
  const team =
    chooseTeam(teams, wanted) ??
    teams.find((entry) => wanted !== null && communities?.[entry.id] === wanted) ??
    null;
  // An address that names an organization shows that one or says it is not theirs: never another
  // community's panel under its name (the first team only stands in when the address names none).
  const state: State =
    phase.at !== 'ready'
      ? phase.at
      : team !== null
        ? 'ready'
        : teams.length > 0 && wanted !== null
          ? 'elsewhere'
          : 'empty';
  const org = team?.id ?? null;
  const outside =
    wanted !== null && (state === 'signed-out' || state === 'empty' || state === 'elsewhere')
      ? (visitor?.(wanted) ?? null)
      : null;
  const several = teams.length > 1;
  const name = team?.name ?? '';
  // Balance and settings also exist on the personal account. Only a resolved
  // team can supply their subject; restore the bare title when leaving it.
  const subject = face === 'balance' || face === 'settings' ? name : '';
  const title = words.names[face];
  useEffect(() => {
    if (!subject) return;
    const bare = document.title;
    document.title = `${title} · ${subject} — Numinia`;
    return () => {
      document.title = bare;
    };
  }, [subject, title]);

  // The organization's settings: which pieces are off and what the panel calls things. Until the till
  // says (or when it does not), today's defaults stand — everything built is on, the «mixed» words.
  useEffect(() => {
    setSettings(null);
    if (org === null) return;
    let current = true;
    void loadSettings(fetch, org).then((read) => {
      if (current) setSettings(read);
    });
    return () => {
      current = false;
    };
  }, [org]);
  const off = useMemo(() => settings?.off ?? [], [settings]);
  // The shared section head above the frame (communities/CommunitySectionHeader.astro) learns which
  // organization this page shows — only one the visitor belongs to — to show its community's sphere.
  useEffect(() => {
    document.dispatchEvent(
      new CustomEvent('numinia:panel-org', { detail: state === 'ready' ? org : null }),
    );
  }, [org, state]);
  // The community's menu, outside this island, drops the lines of the pieces that are off — as
  // they are read and each time Ajustes saves them, with no reload.
  useEffect(() => {
    if (settings === null) return;
    document.dispatchEvent(new CustomEvent('numinia:community-pieces', { detail: settings.off }));
  }, [settings]);
  const shown = useMemo(
    () => withVocabulary(words, settings?.vocabulary ?? DEFAULT_VOCABULARY, locale),
    [words, settings, locale],
  );
  // The laboratory line is for whoever runs the community: a member's rail does not draw it.
  const runs = team === null || runsCommunity(team.role);
  const visible = RAIL.filter((piece) => isOn(piece.id, off) && (piece.id !== 'lab' || runs));
  const lit = railOf(face);
  const faceIsOff = !isOn(face, off);
  const withAction = face === 'agents';
  const panel: PanelContext = {
    words: shown,
    off,
    settings,
    update: setSettings,
    titleSlot: withAction ? titleSlot : null,
  };

  /** Turns the piece this page is back on, from the notice: true when the till took it. */
  const turnFaceOn = async (): Promise<boolean> => {
    if (org === null) return false;
    const saved = await saveSettings(fetch, org, { off: off.filter((piece) => piece !== face) });
    if (saved === null) return false;
    setSettings(saved);
    return true;
  };

  /** A new organization: the address says so (back returns to the last one) and the screen follows. */
  const choose = (id: string): void => {
    window.history.pushState(
      null,
      '',
      `${window.location.pathname}${searchWithOrg(window.location.search, id)}`,
    );
    setWanted(id);
  };

  return (
    <div className="panel" data-org-panel data-face={face} data-state={state}>
      <div className="panel-cambia" data-org-switch>
        <span className="panel-cara" aria-hidden="true">
          {team === null ? '·' : initialsOf(name)}
        </span>
        <div className="panel-cambia-cuerpo">
          {several ? (
            <>
              <label className="panel-pequeno" htmlFor="org-switch">
                {words.switcher}
              </label>
              <select
                id="org-switch"
                className="panel-selector"
                value={org ?? ''}
                onChange={(event) => choose(event.target.value)}
                data-metric="panel-org"
              >
                {teams.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name ?? candidate.id}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
              <span className="panel-pequeno">{words.switcher}</span>
              <strong className="panel-nombre">{name}</strong>
            </>
          )}
        </div>
        {several && <PanelGlyph name="caret-down" size={16} />}
      </div>

      <nav className="panel-riel" aria-label={words.railLabel} data-org-rail>
        <p className="etiqueta">{`${words.piecesLabel} · ${visible.length}`}</p>
        <ul ref={list} data-piece-list>
          {visible.map((piece) => {
            const label = shown.names[piece.id];
            const href = railHref(locale, piece, org);
            if (href === null) {
              // Not built: a place in the list, never a link that fails.
              return (
                <li key={piece.id} data-piece={piece.id} data-building="">
                  <span className="panel-fila">
                    <PanelGlyph name={piece.icon} size={18} />
                    <span className="texto">{label}</span>
                    <span className="obra">
                      <PanelGlyph name="crane-tower" size={14} />
                      <span className="obra-texto">{words.building}</span>
                    </span>
                  </span>
                </li>
              );
            }
            return (
              <li key={piece.id} data-piece={piece.id}>
                <a
                  href={href}
                  aria-current={piece.id === lit ? 'page' : undefined}
                  title={label}
                  data-metric={`panel-nav-${piece.id}`}
                >
                  <PanelGlyph name={piece.icon} size={18} />
                  <span className="texto">{label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="panel-contenido" data-org-content>
        <header className="panel-titulo" data-con-accion={withAction ? '' : undefined}>
          {subject && (
            <p className="etiqueta" data-subject="community">
              {words.switcher} {subject}
            </p>
          )}
          {team !== null && (
            <p className="sr-only" data-org-name>
              {name}
            </p>
          )}
          {/* The page's section head (above the frame) says the name and the one phrase; here they stay for the screen reader, with the organization's own vocabulary. */}
          <h2 className="sr-solo" data-panel-title>
            {shown.names[face]}
          </h2>
          <p className="sr-solo panel-lead">{words.leads[face]}</p>
          {withAction && <div className="panel-titulo-accion" ref={setTitleSlot} />}
        </header>

        {state === 'loading' && <Esqueleto forma="panel" label={words.loading} />}
        {outside}
        {state === 'signed-out' && outside === null && (
          <div className="saldo-marco saldo-fuera" data-org-signed-out>
            <h2>{words.signedOut.title}</h2>
            <p className="saldo-nota">{words.signedOut.text}</p>
            <div>
              <a className="btn btn-primario" href={signIn} data-metric="panel-sign-in">
                {words.signedOut.cta}
              </a>
            </div>
          </div>
        )}
        {(state === 'not-bound' || state === 'failed') && (
          <div className="saldo-marco saldo-fallo" role="alert" data-org-failed>
            <p>{state === 'not-bound' ? words.desk.notBound : words.desk.failed}</p>
            <div>
              <button
                type="button"
                className="btn btn-fantasma"
                onClick={() => {
                  setPhase({ at: 'loading' });
                  forgetSaldoRead();
                  void loadOverview();
                }}
                data-metric="panel-retry"
              >
                {words.desk.retry}
              </button>
            </div>
          </div>
        )}
        {state === 'empty' && outside === null && (
          <div className="saldo-marco" data-org-none>
            <p className="saldo-nota">{words.none.text}</p>
            <div>
              <a className="btn btn-primario" href={saldoHref} data-metric="panel-none-saldo">
                {words.none.cta}
              </a>
            </div>
          </div>
        )}
        {state === 'elsewhere' && outside === null && (
          <div className="saldo-marco" data-org-elsewhere>
            <p className="saldo-nota">{words.elsewhere.text}</p>
            <div>
              <a
                className="btn btn-primario"
                href={ownCommunitiesHref(locale)}
                data-metric="panel-elsewhere-list"
              >
                {words.elsewhere.cta}
              </a>
            </div>
          </div>
        )}
        {state === 'elsewhere' && wanted !== null && elsewhere?.(wanted)}
        {team !== null && faceIsOff && settings !== null && (
          <OffNotice piece={face} words={shown} settings={settings} onTurnOn={turnFaceOn} />
        )}
        {team !== null && !faceIsOff && children?.(team, panel)}
        {!faceIsOff && footer?.({ org, ready: team !== null, words: shown, off })}
      </div>
    </div>
  );
}
