/**
 * Who is of a community NOW, and so who may be shown what its home keeps: the one
 * rule every page and API that reads house data asks. The till's accounts say it,
 * never the home's data file: that file keeps the names of whoever left and lacks
 * whoever has just come in. Fail closed: no session, no desk or a desk that does
 * not answer is a stranger.
 */
import type { AccountDesk, Asker } from './accounts';
import { communityAccountId, type Community } from './communities';
import { HOUSE_ACCOUNTS } from './house-data';

export interface HomeStanding {
  readonly member: boolean;
  readonly manages: boolean;
}

export type HomeCommunity = Pick<Community, 'id' | 'team'>;
type StandingDesk = Pick<AccountDesk, 'overview'>;

export const OUTSIDE: HomeStanding = { member: false, manages: false };

/** The till accounts of a community: the derived one, its card's and its home's. */
async function accountsOf(community: HomeCommunity): Promise<ReadonlySet<string>> {
  return new Set([
    await communityAccountId(community.id),
    ...(community.team === undefined ? [] : [community.team]),
    ...Object.keys(HOUSE_ACCOUNTS).filter((account) => HOUSE_ACCOUNTS[account] === community.id),
  ]);
}

/** What this wallet is in the community at this moment. */
export async function homeStanding(
  desk: StandingDesk | null,
  wallet: string | null,
  community: HomeCommunity,
): Promise<HomeStanding> {
  if (desk === null || wallet === null) return OUTSIDE;
  try {
    const answer = await desk.overview(wallet.toLowerCase());
    if (!('accounts' in answer)) return OUTSIDE;
    const ids = await accountsOf(community);
    // `as: 'house'` is an Oracle looking in, not a member.
    const own = answer.accounts.filter(({ id, as }) => ids.has(id) && as !== 'house');
    return {
      member: own.length > 0,
      manages: own.some(({ role }) => role === 'owner' || role === 'admin'),
    };
  } catch {
    return OUTSIDE;
  }
}

/** The door of a home's things (Bazaar, inventory, keys…): its own people and the house. */
export async function mayEnterHome(
  desk: StandingDesk | null,
  asker: Asker | null,
  community: HomeCommunity,
): Promise<boolean> {
  if (asker === null) return false;
  return asker.house || (await homeStanding(desk, asker.wallet, community)).member;
}
