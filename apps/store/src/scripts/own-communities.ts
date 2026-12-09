/**
 * What is yours on the list of communities: one screen, the same card, all of
 * them or only yours. With a session this reads what the till knows of you
 * (GET /api/saldo — read once for the whole page, shared with the strip and the
 * menu (lib/saldo-once.ts) —, /api/follow, /api/mundos/mine: the reads «Tus comunidades»
 * always made), groups it with lib/belong.ts and, for each community of yours,
 * wraps its card in a cell with a strip under it: your role and what you can
 * do from here — open its panel, stop following. Yours go first. On the
 * «Tuyas» side (`data-own="mine"`) the cards left unwrapped stay hidden (the
 * index's filter reads the same mark).
 *
 * Text is only ever set as text. A read that fails leaves the list as built.
 */

import {
  groupBelong,
  readBelongFollows,
  readBelongOrgs,
  readBelongWorlds,
  type BelongCard,
  type BelongFact,
} from '../lib/belong';
import { PANEL_PATH, localeHref } from '../lib/app-nav';
import { readSaldoOnce } from '../lib/saldo-once';

/** The panel's door in each locale: the only addresses a panel link may take. */
const PANEL_DOORS: readonly string[] = (['en', 'es', 'ja', 'ko', 'pt-br'] as const).map((locale) =>
  localeHref(locale, PANEL_PATH),
);

interface Words {
  readonly roles: { readonly admin: string; readonly member: string; readonly follow: string };
  readonly manage: string;
  readonly unfollow: string;
  readonly failed: string;
  readonly unfollowed: string;
  readonly panelDoor: string;
  readonly followsKey: string;
}

const read = <T>(selector: string): T | null => {
  try {
    return JSON.parse(document.querySelector(selector)?.textContent ?? 'null') as T | null;
  } catch {
    return null;
  }
};

async function bodyOf(path: string, init?: RequestInit): Promise<unknown> {
  try {
    const response = await fetch(path, {
      ...init,
      headers: { accept: 'application/json', ...(init?.headers ?? {}) },
    });
    // The body is always read to its end, answered or refused: an unread
    // 401/404 body keeps its request open, and the page never goes network-idle.
    const text = await response.text();
    return response.ok ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}
const post = (path: string, body: unknown): Promise<unknown> =>
  bodyOf(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const grid = document.querySelector<HTMLElement>('#communities[data-own]');
const facts = read<readonly BelongFact[]>('[data-belong-facts]');
const words = read<Words>('[data-own-words]');
const template = document.querySelector<HTMLTemplateElement>('[data-born-card]');

let toast: HTMLParagraphElement | null = null;
let hide = 0;
function say(text: string): void {
  if (toast === null) {
    toast = document.createElement('p');
    toast.className = 'aviso';
    toast.setAttribute('role', 'status');
    document.body.appendChild(toast);
  }
  toast.setAttribute('data-tono', 'exito');
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(hide);
  hide = window.setTimeout(() => {
    if (toast) toast.hidden = true;
  }, 4000);
}

const changed = (): void => {
  document.dispatchEvent(new CustomEvent('communities:changed'));
};

/** The list this browser used to keep is carried over once, as the community's page does. */
async function carryOver(key: string): Promise<void> {
  let kept: unknown;
  try {
    kept = JSON.parse(localStorage.getItem(key) ?? '[]');
  } catch {
    kept = [];
  }
  const ids = Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : [];
  if (ids.length === 0) return;
  let allOk = true;
  for (const id of ids)
    allOk = (await post('/api/follow', { communityId: id, on: true })) !== null && allOk;
  if (allOk) {
    try {
      localStorage.removeItem(key);
    } catch {
      // The key stays; it is carried over next time.
    }
  }
}

/** A community of yours the register lacks: the same card, with what the till says of it. */
function cardOf(card: BelongCard, door: string, accountId: string): HTMLAnchorElement | null {
  const made = template?.content.firstElementChild?.cloneNode(true);
  if (!(made instanceof HTMLAnchorElement)) return null;
  made.href = `${door}?org=${encodeURIComponent(accountId)}`;
  made.dataset['community'] = card.key;
  made.dataset['search'] = card.name.toLowerCase();
  made.dataset['places'] = '';
  made.dataset['sortName'] = card.name;
  for (const field of made.querySelectorAll<HTMLElement>('[data-card]')) {
    field.textContent = field.dataset['card'] === 'name' ? card.name : '';
  }
  const letter = made.querySelector<HTMLElement>('.cover b');
  if (letter) letter.textContent = card.name.trim().charAt(0).toUpperCase();
  return made;
}

/** `door` is one of `PANEL_DOORS`; `null` leaves the panel link out. */
function strip(card: BelongCard, w: Words, cell: HTMLElement, door: string | null): HTMLElement {
  const box = document.createElement('div');
  box.className = 'franja-tuya';
  const role = document.createElement('span');
  role.className = 'papel';
  role.setAttribute('role', 'status');
  role.textContent = w.roles[card.role];
  box.append(role);
  if (card.role === 'admin' && card.accountId !== null && door !== null) {
    const link = document.createElement('a');
    link.href = `${door}?org=${encodeURIComponent(card.accountId)}`;
    link.dataset['metric'] = 'belong-panel';
    link.textContent = w.manage;
    link.setAttribute('aria-label', `${w.manage}: ${card.name}`);
    box.append(link);
  } else if (card.role === 'follow') {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset['metric'] = 'belong-unfollow';
    button.textContent = w.unfollow;
    button.setAttribute('aria-label', `${w.unfollow}: ${card.name}`);
    button.addEventListener('click', async () => {
      button.disabled = true;
      const view = await post('/api/follow', { communityId: card.key, on: false });
      if (view === null) {
        role.textContent = w.failed;
        button.disabled = false;
        return;
      }
      cell.remove();
      say(w.unfollowed);
      changed();
      document.dispatchEvent(new CustomEvent('numinia:you-counts'));
    });
    box.append(button);
  }
  return box;
}

async function load(list: HTMLElement, known: readonly BelongFact[], w: Words): Promise<void> {
  await carryOver(w.followsKey);
  const [overview, follows, worlds] = await Promise.all([
    readSaldoOnce((input, init) => fetch(input, init)),
    bodyOf('/api/follow'),
    bodyOf('/api/mundos/mine'),
  ]);
  const groups = groupBelong(
    readBelongOrgs(overview) ?? [],
    readBelongFollows(follows),
    readBelongWorlds(worlds),
    known,
  );
  const mineOnly = list.dataset['own'] === 'mine';
  // The panel's path comes out of the page's own JSON: a link takes it only when it is one of the
  // panel's own doors, and then the known constant is used, never the text read from the page.
  const door = PANEL_DOORS.find((known) => known === w.panelDoor) ?? null;
  const yours = [...groups.lead, ...groups.member, ...groups.follow];
  const cells: HTMLElement[] = [];
  for (const card of yours) {
    const anchor =
      [...list.querySelectorAll<HTMLAnchorElement>('a[data-community]')].find(
        (found) => found.dataset['community'] === card.key,
      ) ??
      (mineOnly && card.accountId !== null && door !== null
        ? cardOf(card, door, card.accountId)
        : null);
    if (anchor === null) continue;
    const cell = document.createElement('div');
    cell.className = 'celda-tuya';
    cell.dataset['mine'] = card.role;
    cell.append(anchor, strip(card, w, cell, door));
    cells.push(cell);
  }
  list.prepend(...cells);
  list.setAttribute('data-own-ready', '');
  changed();
  document.dispatchEvent(new CustomEvent('numinia:you-counts'));
}

const signedIn = (): boolean => document.documentElement.getAttribute('data-session') === 'in';

if (grid && facts && words) {
  const start = (): void => void load(grid, facts, words);
  if (signedIn()) start();
  else {
    const watcher = new MutationObserver(() => {
      if (!signedIn()) return;
      watcher.disconnect();
      start();
    });
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-session'],
    });
  }
}
