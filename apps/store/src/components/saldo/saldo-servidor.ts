/**
 * What the balance screen shows, read on the server through the very answers of
 * /api/saldo: the session's own cookie says who asks and the till decides what
 * they may see. Nothing is worked out here that the till did not send.
 */
import { sessionAsker } from '../../lib/auth/session-wallet';
import {
  readAccess,
  readOverview,
  readProblem,
  readSettings,
  readStatement,
  type DeskAccess,
  type DeskStatement,
  type SpendRange,
} from '../../lib/accounts';
import {
  accountsFrom,
  answerOverview,
  answerSettings,
  answerStatement,
} from '../../lib/accounts-source';
import { closedAccounts } from '../../lib/community-closure-door';
import { orgFromSearch } from '../../lib/panel';
import { isOn } from '../../lib/panel-settings';
import { runtimeBinding } from '../../lib/runtime-env';
import { logEvent } from '../../lib/telemetry';
import { LEGACY_GONE_ACCOUNTS } from '../communities/register';

export type BalanceRead =
  | { readonly at: 'signed-out' | 'not-bound' | 'failed' }
  /** The community is not among the ones this session may look at. */
  | { readonly at: 'not-yours' }
  /** The community switched its balance off in its settings. */
  | { readonly at: 'off'; readonly account: string }
  | {
      readonly at: 'ready';
      readonly statement: DeskStatement;
      readonly access: DeskAccess | null;
      readonly personalId: string | null;
      /** The register's community of this account, when it has one. */
      readonly community: string | null;
      /** The community's name; null on one's own account. */
      readonly name: string | null;
    };

/** The range the charts are drawn for: the widest period chosen in the filter. */
export function rangeOf(params: URLSearchParams): SpendRange {
  const chosen = params.getAll('filter');
  if (chosen.includes('m12')) return '12m';
  return chosen.includes('d7') && !chosen.includes('d30') ? '7d' : '30d';
}

export async function readBalance(
  token: string | undefined,
  url: URL,
  communities: Readonly<Record<string, string>>,
): Promise<BalanceRead> {
  const asker = await sessionAsker(token);
  if (asker === null) return { at: 'signed-out' };
  const till = accountsFrom({
    binding: runtimeBinding('TILL_ACCOUNTS'),
    dataSource: process.env.DATA_SOURCE,
  });
  if (till === null) return { at: 'not-bound' };
  const hidden = await closedAccounts(till, asker.house, logEvent, await LEGACY_GONE_ACCOUNTS);
  const overview = await answerOverview(till, asker, logEvent, hidden);
  const accounts = overview.ok ? readOverview(await overview.json()) : null;
  if (accounts === null) return { at: 'failed' };
  const personal = accounts.find((entry) => entry.kind === 'personal');
  const teams = accounts.filter((entry) => entry.kind === 'team');
  const named = url.searchParams.has('org');
  const org = orgFromSearch(url.search);
  const account = named
    ? (teams.find((team) => team.id === org) ??
      teams.find((team) => org !== null && communities[team.id] === org))
    : personal;
  if (account === undefined) return { at: named ? 'not-yours' : 'failed' };

  const ask = new URL('/api/saldo/statement', url);
  ask.searchParams.set('cuenta', account.id);
  if (account.kind === 'team') {
    const answer = await answerSettings(till, asker, ask);
    const settings = answer.ok ? readSettings(await answer.json()) : null;
    if (settings !== null && !isOn('balance', settings.off)) {
      return { at: 'off', account: account.id };
    }
  }
  ask.searchParams.set('rango', rangeOf(url.searchParams));
  const answer = await answerStatement(till, asker, ask);
  const json: unknown = await answer.json().catch(() => null);
  const statement = answer.ok ? readStatement(json) : null;
  if (statement === null) {
    const problems = (json as { problems?: unknown } | null)?.problems;
    const refused =
      Array.isArray(problems) &&
      ['notMember', 'needs', 'ownersOnly'].includes(readProblem(problems.map(String)).key);
    return { at: refused ? 'not-yours' : 'failed' };
  }
  return {
    at: 'ready',
    statement,
    access: readAccess(json),
    personalId: personal?.id ?? null,
    community: communities[account.id] ?? null,
    name: account.kind === 'team' ? (account.name ?? account.id) : null,
  };
}
