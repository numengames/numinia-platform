/**
 * Founding a community, step by step (2026-12-09): a few steps that show
 * progress. The house's form asks the name, then who runs it, then founds:
 * an invitation is made first, then the card is written and its archive made,
 * and an Oracle is put in charge once the card exists (see `foundingTasks`).
 * Each task shows as it goes, and the end shows the community's road.
 *
 * Only the name is required. Who runs it can wait («Más tarde»), the card is
 * never a duty, and an optional web address is what NWOS reads to prepare the
 * card and the base documents. The road is then what comes next: NWOS reading
 * the web (when there is one), a blank world born asleep, its AI, and
 * inviting people.
 *
 * A local install reloads the page when the card's file lands, so the
 * founding is kept in the tab's session storage and picked up after the
 * reload: `readFounding` reads it back, never trusting its shape. Who the
 * chosen Oracle is (name and wallet) is never stored: `keptText` leaves it out.
 */

import { readForm, type CommunityForm } from './community-form';

/** Who runs the new community, as chosen in step 2. */
export type FoundingOwner = 'oracle' | 'outside' | 'none';

/** The tasks of the founding screen, in order. */
export type FoundingTask = 'owner' | 'card' | 'archive';

/** The milestones of a community's road, in order. */
export type Milestone = 'founded' | 'owner' | 'nwos' | 'world' | 'ai' | 'invite';

/** What the tab keeps while a community is being founded. */
export interface Founding {
  readonly id: string;
  readonly name: string;
  readonly owner: FoundingOwner;
  /** The Oracle put in charge, by name and wallet (owner `oracle`): in memory only. */
  readonly oracle?: string;
  readonly wallet?: string;
  /** The invitation's id, its token and its end (owner `outside`). */
  readonly invitationId?: string;
  readonly token?: string;
  readonly expiresAt?: string;
  /** Its web address, when it has one: NWOS reads it. */
  readonly web?: string;
  /** The form its founder picked (lib/community-form.ts). */
  readonly form?: CommunityForm;
  /** The task the founding was at when kept. */
  readonly at: FoundingTask | 'done';
}

/**
 * The tasks a founding runs, in order. An invitation is made before the card (a refused one writes
 * nothing); an Oracle is put in charge once the card exists; the archive is made with the card.
 */
export function foundingTasks(owner: FoundingOwner): readonly FoundingTask[] {
  if (owner === 'outside') return ['owner', 'card', 'archive'];
  if (owner === 'oracle') return ['card', 'archive', 'owner'];
  return ['card', 'archive'];
}

/** The task after one, or `done` after the last. */
export function nextTask(owner: FoundingOwner, task: FoundingTask): FoundingTask | 'done' {
  const tasks = foundingTasks(owner);
  return tasks[tasks.indexOf(task) + 1] ?? 'done';
}

/** The founding once its invitation was withdrawn: back at its first task, with no link to hand over. */
export function withoutInvitation(founding: Founding): Founding {
  const { invitationId: _id, token: _token, expiresAt: _end, ...rest } = founding;
  return { ...rest, at: 'owner' };
}

/** What the tab stores of a founding: all of it but who the chosen Oracle is. */
export function keptText(founding: Founding): string {
  const { oracle: _oracle, wallet: _wallet, ...rest } = founding;
  return JSON.stringify(rest);
}

/** How far the founding is, 0 to 1, given how many of its tasks are done. */
export function foundingProgress(tasks: readonly FoundingTask[], done: number): number {
  if (tasks.length === 0) return 1;
  return Math.min(1, Math.max(0, done / tasks.length));
}

/**
 * The community's road once founded: founded is done; someone in charge is done for an Oracle,
 * waiting for an invitation, still open with nobody chosen; then NWOS reads its web (only when it
 * gave one), its blank world, its AI and inviting its people, all ahead.
 */
export function milestonesAfter(
  owner: FoundingOwner,
  hasWeb: boolean,
): readonly { readonly id: Milestone; readonly state: 'done' | 'waiting' | 'ahead' }[] {
  return [
    { id: 'founded', state: 'done' },
    { id: 'owner', state: owner === 'oracle' ? 'done' : owner === 'outside' ? 'waiting' : 'ahead' },
    ...(hasWeb ? [{ id: 'nwos' as const, state: 'ahead' as const }] : []),
    { id: 'world', state: 'ahead' },
    { id: 'ai', state: 'ahead' },
    { id: 'invite', state: 'ahead' },
  ];
}

/** The register keeps a link up to this long. */
const WEB_MAX = 300;

/**
 * A web address as typed, made one the register takes: empty is no web (''), a bare host gets
 * `https://`, `http://` is raised to `https://`; null when it is no web address (no dot in the
 * host, spaces, another scheme, too long).
 */
export function webAddress(typed: string): string | null {
  const text = typed.trim();
  if (text === '') return '';
  const raised = /^http:\/\//i.test(text)
    ? `https://${text.slice(7)}`
    : /^[a-z][a-z0-9+.-]*:/i.test(text)
      ? text
      : `https://${text}`;
  let url: URL;
  try {
    url = new URL(raised);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !url.hostname.includes('.') || /\s/.test(text)) return null;
  const href = url.href;
  return href.length > WEB_MAX ? null : href;
}

const OWNERS: readonly string[] = ['oracle', 'outside', 'none'];
const STAGES: readonly string[] = ['owner', 'card', 'archive', 'done'];
const optText = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** The founding the tab kept, or null when there is none or it cannot be read. */
export function readFounding(stored: string | null): Founding | null {
  if (stored === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(stored);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const item = raw as Record<string, unknown>;
  const id = optText(item['id']);
  const name = optText(item['name']);
  const owner = item['owner'];
  const at = item['at'];
  if (id === undefined || name === undefined) return null;
  if (typeof owner !== 'string' || !OWNERS.includes(owner)) return null;
  if (typeof at !== 'string' || !STAGES.includes(at)) return null;
  const invitationId = optText(item['invitationId']);
  const token = optText(item['token']);
  const expiresAt = optText(item['expiresAt']);
  const web = optText(item['web']);
  const form = readForm(item['form']);
  return {
    id,
    name,
    owner: owner as FoundingOwner,
    at: at as Founding['at'],
    ...(invitationId === undefined ? {} : { invitationId }),
    ...(token === undefined ? {} : { token }),
    ...(expiresAt === undefined ? {} : { expiresAt }),
    ...(form === null ? {} : { form }),
    ...(web === undefined ? {} : { web }),
  };
}
