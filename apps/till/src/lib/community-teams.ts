/**
 * A community's organization (cut «Una comunidad ES una organización»,
 * 2026-10-16), the pure part: the community id numinia.com sends, read as
 * untrusted; the till account id worked out from it; the words of the
 * refusals. Pure — no database. A malformed field is a problem in words,
 * never a throw.
 */

import {
  rolesFromTemplate,
  type LocalizedString,
  type OrganizationRole,
  type SupportedLocale,
} from '@numinia/domain';
import { readTeamName } from './accounts';
import { FOUNDER_COMMUNITY } from './closures';

/**
 * The installation's own community (`HOUSE_COMMUNITY`, the same setting numinia.com reads): the
 * one never closed, whose administrators are the Oracles. Told nothing, or something that is not
 * a community id, it is the founding one.
 */
export function houseCommunityOf(told: unknown): string {
  return readCommunityId(typeof told === 'string' ? told.trim() : told) ?? FOUNDER_COMMUNITY;
}

/** The most communities one `openAllCommunities` call opens. */
const OPEN_ALL_MAX = 50;

/** A register page's id: lowercase letters, digits and hyphens, never leading with one. */
const COMMUNITY_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;

export const COMMUNITY_PROBLEMS = {
  notHouse: 'only the house opens the organization of a community',
  community:
    'communityId must be 1 to 63 characters: lowercase letters, digits and hyphens, not starting with a hyphen',
  communities: `communities must be a list of 1 to ${OPEN_ALL_MAX} objects with an id (a community id) and a name (1 to 60 characters)`,
} as const;

/**
 * The administrator role of the installation's own community has a name of its
 * own: the Oracles. Any other community is born with the Team template as it is.
 */
const HOUSE_ADMINISTRATOR_NAME: LocalizedString = {
  es: 'Oráculos',
  en: 'Oracles',
  ja: 'オラクル',
  ko: '오라클',
  'pt-br': 'Oráculos',
};

/**
 * The roles a community's organization is born with: the Team template's, in
 * one language, with the administrator role renamed in the house community
 * (the colour and the permission stay the template's).
 */
export function communityRoles(
  communityId: string,
  locale: SupportedLocale,
  makeId: (index: number) => string,
  house: string = FOUNDER_COMMUNITY,
): readonly OrganizationRole[] {
  const roles = rolesFromTemplate('team', locale, makeId);
  if (communityId !== house) return roles;
  return roles.map((role) =>
    role.permissions.includes('administrator')
      ? { ...role, name: HOUSE_ADMINISTRATOR_NAME[locale] }
      : role,
  );
}

/** One community to open: its register id and its name. */
export interface CommunityToOpen {
  readonly id: string;
  readonly name: string;
}

/** The 1 to 50 `{id, name}` pairs numinia.com sends, or undefined if any is out of shape. */
export function readCommunities(value: unknown): readonly CommunityToOpen[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > OPEN_ALL_MAX) return undefined;
  const read: CommunityToOpen[] = [];
  for (const item of value as readonly unknown[]) {
    if (typeof item !== 'object' || item === null) return undefined;
    const id = readCommunityId((item as Record<string, unknown>)['id']);
    const name = readTeamName((item as Record<string, unknown>)['name']);
    if (id === undefined || name === undefined) return undefined;
    read.push({ id, name });
  }
  return read;
}

/** A community id as the register writes it, or undefined. */
export function readCommunityId(value: unknown): string | undefined {
  return typeof value === 'string' && COMMUNITY_ID.test(value) ? value : undefined;
}

/**
 * The till account of a community: derived from its id, so two first calls
 * at once make one account and the id never has to be kept anywhere. The
 * same shape as a founded organization's random id: `acc_t_` and 32 hex.
 */
export async function communityAccountId(communityId: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`numinia-till community ${communityId}`),
  );
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0'));
  return `acc_t_${hex.join('').slice(0, 32)}`;
}
