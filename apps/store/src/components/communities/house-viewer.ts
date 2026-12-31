/** A home's own rooms, drawn for whoever asks. */
import { SESSION_COOKIE } from '../../lib/auth/server';
import { sessionWallet } from '../../lib/auth/session-wallet';
import type { Community } from '../../lib/communities';
import type { HouseData } from '../../lib/house-data';
import { standingIn } from './home-door';
import { roomCache } from './room-load';

interface Asked {
  readonly cookies: { get(name: string): { value: string } | undefined };
  readonly response: { readonly headers: Headers };
}

/** For a visitor there are no papers, not even their names; an answer to a session is never a shared copy. */
export async function houseForViewer(
  asked: Asked,
  community: Community,
  house: HouseData,
): Promise<HouseData> {
  const wallet = await sessionWallet(asked.cookies.get(SESSION_COOKIE)?.value);
  asked.response.headers.set(
    'cache-control',
    roomCache(community, asked.cookies.get(SESSION_COOKIE) !== undefined),
  );
  const { papeles = [], ...rest } = house;
  return (await standingIn(wallet, community)).member ? { ...rest, papeles } : rest;
}
