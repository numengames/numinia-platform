/**
 * What the prices screen shows, read on the server. An Oracle reads the till's
 * desk through the very answer of /api/admin/prices and keeps only its versions:
 * the machines and who rents them never reach the page. Anyone else signed in
 * reads the tariff of their own balance, as «Saldo» does, and nothing more.
 */
import { hasPermission } from '@numinia/domain';
import type { DeskTariff } from '../../../lib/accounts';
import { authConfigured, verifySession } from '../../../lib/auth/server';
import { readAnswer, type DeskView } from '../../../lib/prices';
import { answerRead, deskFrom } from '../../../lib/prices-source';
import { runtimeBinding } from '../../../lib/runtime-env';
import { readBalance } from '../../saldo/saldo-servidor';

export type PricesRead =
  | { readonly at: 'signed-out' | 'not-bound' | 'failed' }
  /** `desk` only for whoever may change the tariff. */
  | {
      readonly at: 'ready';
      readonly tariff: DeskTariff | null;
      readonly desk: DeskView | null;
    };

/** The version in force, cut to what «Saldo» tells. */
function inForce(desk: DeskView): DeskTariff | null {
  const version = desk.versions.find((entry) => entry.id === desk.inForceId);
  if (version === undefined) return null;
  const { keepDaysAtZero, noticeDaysForRise } = version.rules;
  return {
    startsOn: version.startsOn,
    sizes: version.sizes,
    rules: { keepDaysAtZero, noticeDaysForRise },
  };
}

export async function readPrices(token: string | undefined, url: URL): Promise<PricesRead> {
  if (!authConfigured() || !token) return { at: 'signed-out' };
  const session = await verifySession(token);
  if (!session.valid) return { at: 'signed-out' };

  if (hasPermission(session.payload.rank, 'edit-system-config')) {
    const answer = await answerRead(
      deskFrom({ binding: runtimeBinding('TILL_ORACLE'), dataSource: process.env.DATA_SOURCE }),
      session.payload.sub,
    );
    if (answer.status === 503) return { at: 'not-bound' };
    const read = answer.ok ? readAnswer(await answer.json()) : null;
    if (read === null) return { at: 'failed' };
    return { at: 'ready', tariff: inForce(read.desk), desk: read.desk };
  }

  // The person's own account, whatever the address says.
  const balance = await readBalance(token, new URL(url.pathname, url), {});
  if (balance.at === 'signed-out' || balance.at === 'not-bound') return { at: balance.at };
  if (balance.at !== 'ready') return { at: 'failed' };
  return { at: 'ready', tariff: balance.statement.tariff ?? null, desk: null };
}
