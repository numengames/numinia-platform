/**
 * A world's own page: the island. The page (./WorldPage.astro) draws the
 * hero, the facts, the encounters, the machine and the community from what
 * the server read; this reads GET /api/mundos/<id> — no session needed —
 * and says whose the world is. It draws into the page's slots: «Entrar»
 * (the pass flow) in the hero for a signed-in person, «Gestionarlo» and
 * «Quién entra» for the people of the world's organization (and the
 * house), who also get the management mode: a switch «Ficha | Gestión» in
 * the head's actions row (the organization that pays for a world is the one
 * that administers it). «Gestión» replaces the page's body with an index of
 * four sections, each with its status line (who enters, the IAs, the
 * functions, the profile), and ONE card that shows the chosen one; the
 * server (only for whoever the house's server room lets in) sits with the
 * functions. The mode and the section live in the URL hash
 * (`#gestion/funciones`). Every section stays mounted, hidden when it is
 * not the chosen one, so each can say its status in the index. Nothing is
 * stored.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { WorldPageMessages } from '../../i18n/mundos';
import type { WorldProfileWords } from '../../i18n/world-profile';
import type { WorldsRoomMessages } from '../../i18n/worlds';
import {
  GESTION_SECTIONS,
  gestionFromHash,
  gestionHash,
  type GestionSection,
  type ProfileGap,
} from '../../lib/world-profile';
import { fill, readRoles, type DeskRoles } from '../../lib/accounts';
import { enterersOf, personLabel, shownPeople } from '../../lib/world-people';
import { enterWorld, loadWorldPage, type PageSheet } from '../../lib/mundos';
import {
  aiStatus,
  entersStatus,
  functionsStatus,
  profileStatus,
  type EntersFigures,
  type FunctionsFigures,
  type Summary,
} from '../../lib/world-gestion';
import { LunaEspera } from '../chrome/LunaEspera';
import { PanelGlyph } from '../panel/PanelGlyph';
import { AiSection } from './AiSection';
import { FunctionsSection } from './FunctionsSection';
import { useWorldDoor } from './use-world-door';
import { WorldServer } from './WorldServer';

type Read = { readonly at: 'loading' } | PageSheet;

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

/** The section of the index → the glyph beside it. */
const SECTION_GLYPH = {
  entra: 'users',
  ia: 'robot',
  funciones: 'lightning',
  ficha: 'file-text',
} as const;

/** The page's slots this island draws into (WorldPage.astro). */
const SLOTS = {
  enter: '[data-world-enter-slot]',
  manage: '[data-world-manage-slot]',
  enters: '[data-world-enters-slot]',
} as const;

/** A slot of the page, emptied of what the server put there, once the island is in the browser; null on the server. */
function useSlot(selector: string): HTMLElement | null {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const found = document.querySelector<HTMLElement>(selector);
    if (found !== null) found.replaceChildren();
    setSlot(found);
  }, [selector]);
  return slot;
}

/** Draws `children` into the page's slot. */
function Into({ selector, children }: { readonly selector: string; readonly children: ReactNode }) {
  const slot = useSlot(selector);
  return slot === null ? null : createPortal(children, slot);
}

/**
 * «Quién entra», read from the organization's roles — what the till already says to people in
 * it and to the house: nothing is asked twice and nothing is made up. Where the till does not
 * answer, the section says so and the fact in the page keeps the guest line. It reports its
 * figures to the management index.
 */
function Enters({
  org,
  words,
  unavailable,
  onSummary,
}: {
  readonly org: string;
  readonly words: WorldPageMessages;
  /** What the section says while the till has not answered, or cannot. */
  readonly unavailable: string;
  readonly onSummary: (summary: Summary<EntersFigures>) => void;
}) {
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
  useEffect(() => {
    onSummary(
      found !== null
        ? {
            at: 'ready',
            value: {
              everyone: found.everyone,
              roles: found.roles.length,
              people: found.people.length,
            },
          }
        : failed
          ? { at: 'failed' }
          : { at: 'loading' },
    );
  }, [found, failed, onSummary]);

  if (found === null) {
    return (
      <section
        className="mundo-gestion-parte mundo-entran"
        aria-labelledby="mundo-entran-t"
        data-world-enters-pending
      >
        <h3 id="mundo-entran-t">{words.enters.title}</h3>
        {failed && <p className="saldo-nota">{unavailable}</p>}
      </section>
    );
  }
  const { list, rest } = shownPeople(found.people);
  const rule = found.everyone
    ? words.enters.everyone
    : found.roles.length > 0
      ? found.roles.map((role) => role.name).join(' · ')
      : words.enters.owners;
  return (
    <>
      <Into selector={SLOTS.enters}>
        <span data-world-enters-rule>{rule}</span>
      </Into>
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
    </>
  );
}

export function WorldView({
  worldId,
  words,
  homeHref,
  fixture,
  placed,
  room,
  roomHref,
  sessionHref,
  profile,
  gestion,
}: {
  readonly worldId: string;
  readonly words: WorldPageMessages;
  /** The site's start, where «Volver» leads. */
  readonly homeHref: string;
  /** DATA_SOURCE=fixture: the «IA» section talks to an in-memory door. */
  readonly fixture: boolean;
  /** Whether the page already drew the world's community (the index lists it). */
  readonly placed: boolean;
  /** The server room's words: its dialogs open here for this world. */
  readonly room: WorldsRoomMessages;
  /** The server room (LAP → Mundos) in this locale. */
  readonly roomHref: string;
  /** Where a wallet the room cannot find is connected again. */
  readonly sessionHref: string;
  /** «Ficha del mundo»: drawn for the people who run the world. */
  readonly profile: ProfileCard;
  /** The management mode's words: the switch, the index and its status lines. */
  readonly gestion: WorldProfileWords['gestion'];
}) {
  const [read, setRead] = useState<Read>({ at: 'loading' });
  const [entering, setEntering] = useState(false);
  const [enterFailed, setEnterFailed] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    setRead({ at: 'loading' });
    setRead(await loadWorldPage(fetch, worldId));
  }, [worldId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Coming back to the page (bfcache) must not find the button still working.
  useEffect(() => {
    const again = (event: PageTransitionEvent): void => {
      if (event.persisted) setEntering(false);
    };
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  }, []);

  const page = read.at === 'ready' ? read.page : null;
  const guest = page?.url ?? null;

  // A tap on the sphere is «Entrar» (2026-12-04): signed in, the sphere opens into the
  // world (the island is fetched only now); signed out, the link goes to the sign-in door
  // as it is. A drag never reaches here (the sphere's own drag shuts the click).
  useEffect(() => {
    const sphere = document.querySelector<HTMLAnchorElement>('[data-world-sphere]');
    if (sphere === null) return;
    const onTap = (event: MouseEvent): void => {
      if (document.documentElement.dataset['session'] !== 'in') return;
      event.preventDefault();
      const ball = sphere.querySelector<HTMLElement>('.descubre-bola') ?? sphere;
      void import('./world-enter-island').then(({ openWorld }) =>
        openWorld({
          sphere: ball,
          name: sphere.dataset['worldTitle'] ?? sphere.dataset['worldName'] ?? '',
          label: sphere.dataset['worldLabel'] ?? '',
          loading: sphere.dataset['worldLoading'] ?? '',
          cover: sphere.dataset['worldCover'] ?? null,
          fetchAddress: () => enterWorld(fetch, worldId, guest),
          go: (address) => window.location.assign(address),
          failed: () => setEnterFailed(true),
        }),
      );
    };
    sphere.addEventListener('click', onTap);
    return () => sphere.removeEventListener('click', onTap);
  }, [worldId, guest]);

  const home = page?.home ?? null;
  const manages = page !== null && page.manage && home !== null;
  // One door for the blocks that manage the world: one pass asked for, one pass renewed.
  const door = useWorldDoor(worldId, page?.url ?? null, fixture);

  // The management mode: which view, which section. Both live in the URL hash, so a reload keeps them.
  const [mode, setMode] = useState<'ficha' | 'gestion'>('ficha');
  const [section, setSection] = useState<GestionSection>('entra');
  const [entersSummary, setEntersSummary] = useState<Summary<EntersFigures>>({ at: 'loading' });
  const [aiSummary, setAiSummary] = useState<Summary<number>>({ at: 'loading' });
  const [functionsSummary, setFunctionsSummary] = useState<Summary<FunctionsFigures>>({
    at: 'loading',
  });

  useEffect(() => {
    if (!manages) return;
    const read = (): void => {
      const named = gestionFromHash(location.hash);
      setMode(named === null ? 'ficha' : 'gestion');
      if (named !== null) setSection(named);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [manages]);

  // The player view's body (drawn by the page) gives way to the management view.
  useEffect(() => {
    const body = document.querySelector<HTMLElement>('[data-world-body]');
    if (body !== null) body.hidden = manages && mode === 'gestion';
  }, [manages, mode]);

  /** Chooses the view (and the section), and keeps it in the hash: the tab's own hash for the player view. */
  const show = (next: 'ficha' | 'gestion', chosen: GestionSection = section): void => {
    setMode(next);
    setSection(chosen);
    const tab = document.querySelector<HTMLElement>('[data-world-tabs] [aria-selected="true"]');
    history.replaceState(
      null,
      '',
      next === 'gestion'
        ? gestionHash(chosen)
        : (tab?.dataset['hash'] ?? `${location.pathname}${location.search}`),
    );
  };

  /**
   * «Entrar» goes in this same tab (Pablo, 2026-12-04): works out the
   * address (with the pass for a member, the guest address otherwise) and
   * sends the tab there. The button stays busy while the pass is fetched
   * and after, until the browser has left; when there is no address the
   * person stays here and the page says so. Coming back (bfcache) resets.
   */
  const enter = useCallback(
    async (fallback: string | null): Promise<void> => {
      setEntering(true);
      setEnterFailed(false);
      const address = await enterWorld(fetch, worldId, fallback);
      if (address === null) {
        setEntering(false);
        setEnterFailed(true);
        return;
      }
      window.location.assign(address);
    },
    [worldId],
  );

  return (
    <div className="mundo-pagina" data-world-page={worldId} data-state={read.at}>
      {read.at === 'loading' && (
        <p className="saldo-estado" role="status">
          <LunaEspera /> {words.loading}
        </p>
      )}
      {read.at === 'failed' && (
        <div className="saldo-marco saldo-fallo" role="alert" data-world-failed>
          <p>{words.failed}</p>
          <div>
            <button
              type="button"
              className="btn btn-fantasma"
              onClick={() => void load()}
              data-metric="world-page-retry"
            >
              {words.retry}
            </button>
          </div>
        </div>
      )}
      {read.at === 'missing' && (
        <div className="saldo-marco" data-world-missing>
          <h2>{words.missingTitle}</h2>
          <p className="saldo-nota">{words.missing}</p>
          <div>
            <a className="btn btn-fantasma" href={homeHref} data-metric="world-page-home">
              {words.back}
            </a>
          </div>
        </div>
      )}
      {page !== null && (
        <Into selector={SLOTS.enter}>
          <span data-world-enter>
            <button
              type="button"
              className="btn btn-primario btn-grande"
              onClick={() => void enter(page.url)}
              disabled={entering}
              aria-busy={entering}
              data-metric="world-enter"
            >
              {entering ? words.entering : words.enter}
            </button>
            {enterFailed && (
              <span className="mh-fallo" role="alert" data-world-enter-failed>
                {words.enterFailed}
              </span>
            )}
          </span>
        </Into>
      )}
      {manages && (
        <Into selector={SLOTS.manage}>
          <div
            className="mundo-modo"
            role="group"
            aria-label={gestion.switchLabel}
            data-world-mode-switch
          >
            <button
              type="button"
              aria-pressed={mode === 'ficha'}
              onClick={() => show('ficha')}
              data-metric="world-mode-ficha"
            >
              <PanelGlyph name="planet" size={16} />
              {gestion.ficha}
            </button>
            <button
              type="button"
              aria-pressed={mode === 'gestion'}
              onClick={() => show('gestion')}
              data-metric="world-mode-gestion"
              data-world-manage-act
            >
              <PanelGlyph name="gear" size={16} />
              {gestion.manage}
            </button>
          </div>
        </Into>
      )}
      {page !== null && !placed && (
        <section
          className="saldo-marco mundo-casa"
          data-world-home={home === null ? 'none' : 'org'}
        >
          <p className="etiqueta">{words.homeLabel}</p>
          {home === null ? (
            <>
              <h2 data-world-org>{words.unplaced}</h2>
              <p className="saldo-nota">{words.unplacedNote}</p>
            </>
          ) : (
            <h2 data-world-org>{home.accountName}</h2>
          )}
        </section>
      )}
      {manages && (
        <div
          className="mundo-gestion-vista"
          id="mundo-admin"
          hidden={mode !== 'gestion'}
          data-world-manage
          data-section={section}
        >
          <nav className="mundo-gindice" aria-label={gestion.indexLabel}>
            {GESTION_SECTIONS.map((id) => {
              const status =
                id === 'entra'
                  ? entersStatus(entersSummary, gestion.status)
                  : id === 'ia'
                    ? aiStatus(aiSummary, gestion.status)
                    : id === 'funciones'
                      ? functionsStatus(functionsSummary, gestion.status)
                      : profileStatus(profile.gaps.length, gestion.status);
              const label =
                id === 'entra'
                  ? gestion.sections.enters
                  : id === 'ia'
                    ? gestion.sections.ai
                    : id === 'funciones'
                      ? gestion.sections.functions
                      : gestion.sections.profile;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={section === id ? 'true' : undefined}
                  onClick={() => show('gestion', id)}
                  data-metric={`world-gestion-${id}`}
                  data-gestion-item={id}
                >
                  <PanelGlyph name={SECTION_GLYPH[id]} size={20} />
                  <span>
                    <b>{label}</b>
                    <small data-ok={id === 'ficha' && profile.gaps.length === 0 ? '' : undefined}>
                      {status}
                    </small>
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="tarjeta mundo-gpanel">
            <div hidden={section !== 'entra'} data-gestion-panel="entra">
              <Enters
                org={home.accountId}
                words={words}
                unavailable={gestion.status.unavailable}
                onSummary={setEntersSummary}
              />
            </div>
            <div hidden={section !== 'ia'} data-gestion-panel="ia">
              <AiSection
                door={door}
                words={words.ai}
                retryLabel={words.retry}
                onSummary={setAiSummary}
              />
            </div>
            <div hidden={section !== 'funciones'} data-gestion-panel="funciones">
              <FunctionsSection
                door={door}
                words={words.functions}
                aiFailures={words.ai.failures}
                retryLabel={words.retry}
                onSummary={setFunctionsSummary}
              />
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
            </div>
            <div hidden={section !== 'ficha'} data-gestion-panel="ficha">
              <ProfileSection card={profile} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
