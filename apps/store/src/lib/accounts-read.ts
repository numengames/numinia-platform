/**
 * The few readers of the till's overview that a page's script needs (the L.A.P.'s balance and the name on its card):
 * kept apart from lib/accounts.ts, whose permission tables would ride along into the
 * browser. lib/accounts.ts re-exports them. Pure: no zod, no server code.
 */

import type { DeskAccount } from './accounts';

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Cents in a language's own way: «4,20 €», «€4.20». `-0` prints as 0. */
export function formatEuros(cents: number, lang: string): string {
  return new Intl.NumberFormat(lang, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents === 0 ? 0 : cents / 100);
}

export function isAccount(value: unknown): value is DeskAccount {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    (value['kind'] === 'personal' || value['kind'] === 'team') &&
    (value['name'] === null || typeof value['name'] === 'string') &&
    typeof value['role'] === 'string' &&
    typeof value['balanceCents'] === 'number'
  );
}

/** GET /api/saldo: the accounts this wallet sees, or null when the body is not that. */
export function readOverview(json: unknown): DeskAccount[] | null {
  if (!isRecord(json) || !Array.isArray(json['accounts'])) return null;
  const accounts = json['accounts'] as unknown[];
  return accounts.every(isAccount) ? accounts : null;
}

/** One's own profile as GET and POST /api/profile answer it: the avatar's id (it is yours) and its face. */
export interface OwnProfile {
  readonly name: string;
  readonly avatar: string | null;
  readonly face: string | null;
}

export const isTextOrNull = (value: unknown): value is string | null =>
  value === null || typeof value === 'string';

/**
 * GET or POST /api/profile, read in the browser: `{ profile }` — the three
 * fields it knows, or null when nothing is published — or null when the
 * body is not that.
 */
export function readOwnProfile(json: unknown): { readonly profile: OwnProfile | null } | null {
  if (!isRecord(json) || json['ok'] !== true || !('profile' in json)) return null;
  const { profile } = json;
  if (profile === null) return { profile: null };
  if (!isRecord(profile)) return null;
  const { name, avatar, face } = profile;
  return typeof name === 'string' && isTextOrNull(avatar) && isTextOrNull(face)
    ? { profile: { name, avatar, face } }
    : null;
}
