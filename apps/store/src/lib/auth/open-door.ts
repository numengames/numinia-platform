/**
 * The installation's door (piece «login», Ajustes): a machine that runs one community
 * may switch sign-in off. Then whoever opens the platform there is its owner: the
 * middleware hands them the owner's session, signed as any other, so every page and
 * every route reads it the usual way. On (the default), nothing changes.
 */
import type { AccountDesk } from '../accounts';
import { houseOwner } from '../house-data';
import { LEGAL_CORPUS_VERSION } from '../legal';
import { authConfigured, issueSession } from './server';

/** The one community this machine runs, or null (the city). */
const SOLO = (import.meta.env['PUBLIC_SOLO_COMMUNITY'] as string | undefined)?.trim() || null;

/** The platform's door as Ajustes shows it: where it can open, and whether sign-in is asked. */
export interface Door {
  /** Only a machine that runs one community, with an owner, may open its door. */
  readonly solo: string | null;
  readonly signIn: boolean;
}

/** The door's state, read from the owner's settings (sign-in is on unless «login» is off). */
export async function doorOf(desk: AccountDesk | null): Promise<Door> {
  const owner = SOLO === null ? null : houseOwner(SOLO);
  if (owner === null || desk === null) return { solo: null, signIn: true };
  const settings = await desk.settings(owner.wallet, owner.account, false);
  return { solo: SOLO, signIn: !('off' in settings) || !settings.off.includes('login') };
}

/** Opens or closes the door: written as the owner's settings, so the till keeps its log. */
export async function setDoor(desk: AccountDesk, signIn: boolean): Promise<Door> {
  const owner = SOLO === null ? null : houseOwner(SOLO);
  if (owner === null) return { solo: null, signIn: true };
  const settings = await desk.settings(owner.wallet, owner.account, false);
  const off = 'off' in settings ? settings.off.filter((piece) => piece !== 'login') : [];
  await desk.changeSettings(
    owner.wallet,
    owner.account,
    { off: signIn ? off : [...off, 'login'] },
    false,
  );
  return doorOf(desk);
}

/** A page or an API call, not a file. */
function isDoorPath(pathname: string): boolean {
  if (pathname.startsWith('/_astro/') || pathname.startsWith('/api/auth/')) return false;
  return !/\.[a-z0-9]+$/i.test(pathname);
}

/**
 * The owner's session token when the door is open and the asker has none; else null.
 * Asks the desk each time: a switch flipped in Ajustes counts from the next page on.
 */
export async function openDoorSession(
  pathname: string,
  token: string | undefined,
  desk: AccountDesk | null,
): Promise<string | null> {
  if (SOLO === null || desk === null || !authConfigured() || !isDoorPath(pathname)) return null;
  // Never exchange a revoked, expired or invalid cookie for the owner's identity.
  // A presented cookie must stand or fall on each route's normal verification.
  if (token !== undefined) return null;
  const owner = houseOwner(SOLO);
  if (owner === null) return null;
  const settings = await desk.settings(owner.wallet, owner.account, false);
  if (!('off' in settings) || !settings.off.includes('login')) return null;
  return issueSession(owner.wallet, LEGAL_CORPUS_VERSION);
}
