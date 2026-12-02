/**
 * «Resumen» (the panel's first piece): the organization at a glance — what
 * you are in it (owner, the house or a member) with the roles you hold; four
 * cards like the prototype's (cut 2026-10-16 «el dinero»): the worlds with a
 * charge in the last 30 days, the next encounter of its community, its
 * people with the roles shown apart, and its balance with how long it
 * lasts; «Lo último», the newest of its log and of its top-ups; and below,
 * a card per piece the way the LAP's overview has one per door: the screens
 * that exist are links, the ones still to be built say «En construcción»
 * and lead nowhere, and the Oracle's rooms are signposted to the Oracle.
 *
 * Everything comes from the till, read once per organization:
 * /api/saldo/roles (what you are and the people — the same answer «Miembros
 * y roles» reads, so the two never disagree), the statement of the last 30
 * days and the log. What the till refuses this person is not drawn. The
 * next encounter comes from a map made when the site is built
 * (PanelSummary.astro), never from the browser.
 */

import { useEffect, useState } from 'react';
import type { SupportedLocale } from '@numinia/domain';
import type { PanelMessages } from '../../i18n/panel';
import type { PanelSummaryMessages } from '../../i18n/panel-summary';
import {
  fill,
  formatAt,
  formatEuros,
  hasCosts,
  readAccess,
  readRoles,
  readStatement,
  type DeskAccess,
  type DeskAccount,
  type DeskRoles,
  type DeskStatement,
} from '../../lib/accounts';
import { PIECES, pieceHref } from '../../lib/panel';
import {
  chargedWorlds,
  nextEncounter,
  peopleOf,
  type EncounterMap,
  type NextEncounter,
} from '../../lib/panel-summary';
import { runwayOf } from '../../lib/saldo-view';
import { styleRef } from '../../lib/style-ref';
import { PanelFrame, type PanelContext } from './PanelFrame';
import { PanelGlyph } from './PanelGlyph';
import { PanelPasado } from './PanelPasado';

type Load<T> =
  | { readonly at: 'loading' }
  | { readonly at: 'failed' }
  | { readonly at: 'ready'; readonly value: T };

/** One read of the till for this organization: its answer, or failed (refused, or not there). */
async function load<T>(url: string, parse: (json: unknown) => T | null): Promise<Load<T>> {
  try {
    const response = await fetch(url, { headers: { accept: 'application/json' } });
    const json: unknown = await response.json().catch(() => null);
    const value = response.ok ? parse(json) : null;
    return value === null ? { at: 'failed' } : { at: 'ready', value };
  } catch {
    return { at: 'failed' };
  }
}

interface Sheet {
  readonly statement: DeskStatement;
  readonly access: DeskAccess | null;
}

function readSheet(json: unknown): Sheet | null {
  const statement = readStatement(json);
  return statement === null ? null : { statement, access: readAccess(json) };
}

const PEOPLE = PIECES.find((piece) => piece.id === 'gente');
const SETTINGS = PIECES.find((piece) => piece.id === 'settings');
const BALANCE = PIECES.find((piece) => piece.id === 'balance');

function nextWhen(summary: PanelSummaryMessages, next: NextEncounter): string {
  if (next.when === 'now') return summary.next.now;
  return next.days <= 1 ? summary.next.soon : fill(summary.next.inDays, { n: next.days });
}

/** The balance card's second line: how long it lasts, Saldo's words when nothing is left, or — with nothing that costs — that it spends nothing yet. */
function lastsText(summary: PanelSummaryMessages, statement: DeskStatement): string | null {
  if (!hasCosts(statement)) return summary.balance.free;
  const runway = runwayOf(statement.balanceCents, statement.pace);
  if (runway === null) return null;
  if (runway.kind === 'empty') return summary.balance.empty;
  if (runway.kind === 'still') return summary.balance.runwayStill;
  if (runway.days === 0) return summary.balance.runwayLess;
  return runway.days === 1
    ? summary.balance.runwayOne
    : fill(summary.balance.runway, { n: runway.days });
}

/** What you are here, the four cards and «Lo último», for one organization. */
function Glance({
  team,
  locale,
  words,
  summary,
  encounters,
}: {
  readonly team: DeskAccount;
  readonly locale: SupportedLocale;
  readonly words: PanelMessages;
  readonly summary: PanelSummaryMessages;
  readonly encounters: EncounterMap;
}) {
  const [roles, setRoles] = useState<Load<{ roles: DeskRoles; you: string | null }>>({
    at: 'loading',
  });
  const [sheet, setSheet] = useState<Load<Sheet>>({ at: 'loading' });
  const [now] = useState(() => new Date());

  useEffect(() => {
    // A new organization remounts this, so one answer of each is awaited; unmounting drops them.
    let wanted = true;
    const cuenta = encodeURIComponent(team.id);
    void load(`/api/saldo/roles?cuenta=${cuenta}`, readRoles).then((read) => {
      if (wanted) setRoles(read);
    });
    void load(`/api/saldo/statement?cuenta=${cuenta}&rango=30d`, readSheet).then((read) => {
      if (wanted) setSheet(read);
    });
    return () => {
      wanted = false;
    };
  }, [team.id]);

  const settled = roles.at !== 'loading' && sheet.at !== 'loading';
  const people = roles.at === 'ready' ? peopleOf(roles.value.roles) : null;
  const statement = sheet.at === 'ready' ? sheet.value.statement : null;
  const charged = statement === null ? null : chargedWorlds(statement.worlds);
  const next = nextEncounter(encounters, team.id, now);
  const peopleHref = PEOPLE === undefined ? null : pieceHref(locale, PEOPLE, team.id);
  const settingsHref = SETTINGS === undefined ? null : pieceHref(locale, SETTINGS, team.id);
  // The record is a tab of the settings.
  const logHref = settingsHref === null ? null : `${settingsHref}#registro`;
  const runway = statement === null ? null : runwayOf(statement.balanceCents, statement.pace);
  const low =
    statement !== null &&
    hasCosts(statement) &&
    runway !== null &&
    (runway.kind === 'empty' || (runway.kind === 'days' && runway.days <= 3));
  const balanceHref = BALANCE === undefined ? null : pieceHref(locale, BALANCE, team.id);
  const lasts = statement === null ? null : lastsText(summary, statement);

  return (
    <>
      {settled && (
        <div className="saldo-resumen-zona">
          <div className="saldo-resumen" data-summary-cards>
            {people !== null && (
              <section
                className="tarjeta saldo-kpi"
                aria-labelledby="summary-people-t"
                data-summary-card="people"
              >
                <h2 className="etiqueta" id="summary-people-t">
                  {summary.people.title}
                </h2>
                <p className="saldo-kpi-valor mono">
                  {people.members}
                  <small>
                    {people.members === 1 ? summary.people.membersOne : summary.people.members}
                  </small>
                </p>
                {people.hoisted.length > 0 && (
                  <p className="saldo-chips">
                    {people.hoisted.map((role) => (
                      <span key={role.id} className="saldo-chip" data-summary-role>
                        <span
                          className="saldo-punto-rol"
                          ref={styleRef({ background: role.color })}
                          aria-hidden="true"
                        />
                        {role.name} · {role.members}
                      </span>
                    ))}
                  </p>
                )}
                {peopleHref !== null && (
                  <a href={peopleHref} data-metric="panel-summary-people">
                    {words.names.gente} <span aria-hidden="true">→</span>
                  </a>
                )}
              </section>
            )}
            <section
              className="tarjeta saldo-kpi"
              aria-labelledby="summary-next-t"
              data-summary-card="next"
            >
              <h2 className="etiqueta" id="summary-next-t">
                {summary.next.title}
              </h2>
              {next === null ? (
                <>
                  <p className="saldo-kpi-texto">{summary.next.none}</p>
                  <p className="saldo-nota">{summary.next.noneNote}</p>
                </>
              ) : (
                <>
                  <p className="saldo-kpi-texto">
                    <a href={next.encounter.href} data-metric="panel-summary-next">
                      {next.encounter.title}
                    </a>
                  </p>
                  <p className="saldo-nota">
                    {nextWhen(summary, next)} ·{' '}
                    <time dateTime={next.encounter.startsAt}>
                      {formatAt(next.encounter.startsAt, locale)}
                    </time>
                  </p>
                </>
              )}
            </section>
            {charged !== null && (
              <section
                className="tarjeta saldo-kpi"
                aria-labelledby="summary-venues-t"
                data-summary-card="venues"
              >
                <h2 className="etiqueta" id="summary-venues-t">
                  {summary.venues.title}
                </h2>
                {charged === 0 ? (
                  <>
                    <p className="saldo-kpi-texto">{summary.venues.none}</p>
                    <p className="saldo-nota">{summary.venues.noneNote}</p>
                  </>
                ) : (
                  <>
                    <p className="saldo-kpi-valor mono">{charged}</p>
                    <p className="saldo-nota">
                      {charged === 1 ? summary.venues.chargedOne : summary.venues.charged}
                    </p>
                  </>
                )}
              </section>
            )}
            {statement !== null && (
              <section
                className="tarjeta saldo-kpi"
                aria-labelledby="summary-balance-t"
                data-summary-card="balance"
              >
                <h2 className="etiqueta" id="summary-balance-t">
                  {summary.balance.title}
                </h2>
                <p className="saldo-kpi-valor mono">
                  {formatEuros(statement.balanceCents, locale)}
                </p>
                {lasts !== null && <p className="saldo-nota">{lasts}</p>}
                {balanceHref !== null && (
                  <a href={balanceHref} data-metric="panel-summary-balance">
                    {words.names.balance} <span aria-hidden="true">→</span>
                  </a>
                )}
              </section>
            )}
          </div>
          {low && lasts !== null && (
            <section className="resumen-hacer" aria-labelledby="summary-todo-t" data-summary-todo>
              <h2 id="summary-todo-t">{summary.todo.title}</h2>
              <ul>
                <li>
                  <PanelGlyph name="coins" size={20} />
                  <span>
                    <strong>{summary.todo.topUp}</strong>
                    <small>{lasts}</small>
                  </span>
                  {balanceHref !== null && (
                    <a
                      className="btn btn-primario"
                      href={balanceHref}
                      data-metric="panel-summary-top-up"
                    >
                      {summary.todo.topUpGo}
                    </a>
                  )}
                </li>
              </ul>
            </section>
          )}
          <PanelPasado org={team.id} locale={locale} words={summary.latest} logHref={logHref} />
        </div>
      )}
    </>
  );
}

export function PanelResumen({
  locale,
  words,
  summary,
  encounters,
  signIn,
  saldoHref,
}: {
  readonly locale: SupportedLocale;
  readonly words: PanelMessages;
  /** The four cards' and «Lo último»'s words. */
  readonly summary: PanelSummaryMessages;
  /** Per organization, its community's upcoming encounters, made when the site was built. */
  readonly encounters: EncounterMap;
  readonly signIn: string;
  readonly saldoHref: string;
}) {
  return (
    <PanelFrame locale={locale} face="summary" words={words} signIn={signIn} saldoHref={saldoHref}>
      {(team, panel: PanelContext) => (
        <Glance
          key={team.id}
          team={team}
          locale={locale}
          words={panel.words}
          summary={summary}
          encounters={encounters}
        />
      )}
    </PanelFrame>
  );
}
