/**
 * What is yours on the list of communities: one screen, the same card, all of
 * them or only yours. With a session this reads what the till knows of you
 * (GET /api/saldo, /api/follow, /api/mundos/mine), groups it with
 * lib/belong.ts and says on each community of yours the part you have in it
 * (`data-mine`), which is what «Yours» and the role filter read. One of yours
 * the city does not list is added with `data-mine-only`.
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
import { jsonOf } from '../lib/json-body';
import { readSaldoOnce, saldoBody } from '../lib/saldo-once';
import { clonarCarta, pintarCarta } from '../components/communities/community-carta-client';
import { carryOver } from '../components/communities/follow-client';

interface Words {
  readonly roles: { readonly admin: string; readonly member: string; readonly follow: string };
  readonly panelDoor: string;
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
    return await jsonOf(response);
  } catch {
    return null;
  }
}

const grid = document.querySelector<HTMLElement>('#communities');
const facts = read<readonly BelongFact[]>('[data-own-facts]');
const words = read<Words>('[data-own-words]');
const template = document.querySelector<HTMLTemplateElement>('[data-born-card]');

const changed = (): void => {
  document.dispatchEvent(new CustomEvent('communities:changed'));
};

/** A community of yours the register lacks: the same card, with what the till says of it. */
function cardOf(card: BelongCard, door: string): HTMLElement | null {
  const made = template ? clonarCarta(template, card.key) : null;
  if (made === null) return null;
  made.dataset['community'] = card.key;
  made.dataset['search'] = card.name.toLowerCase();
  made.dataset['places'] = '';
  // The same Carta V1 as everywhere: its own name and initials, no logo it does not have.
  pintarCarta(made, {
    name: card.name,
    kind: '',
    summary: '',
    does: '',
    places: '',
    href: door,
    logo: null,
  });
  // What the till does not say of it stays unsaid.
  for (const name of ['accessPublic', 'accessHouse', 'sortAccess', 'sortHeld'])
    delete made.dataset[name];
  for (const cell of made.querySelectorAll<HTMLElement>('[data-f="access"], [data-f="held"]')) {
    cell.textContent = '—';
    cell.dataset['empty'] = '';
  }
  return made;
}

async function load(list: HTMLElement, known: readonly BelongFact[], w: Words): Promise<void> {
  // What this browser followed before the till knew goes up first, so it is read below.
  await carryOver();
  const [overview, follows, worlds] = await Promise.all([
    readSaldoOnce((input, init) => fetch(input, init)).then(saldoBody),
    bodyOf('/api/follow'),
    bodyOf('/api/mundos/mine'),
  ]);
  const groups = groupBelong(
    readBelongOrgs(overview) ?? [],
    readBelongFollows(follows),
    readBelongWorlds(worlds),
    known,
  );
  for (const card of [...groups.lead, ...groups.member, ...groups.follow]) {
    let anchor =
      [...list.querySelectorAll<HTMLElement>('[data-com-carta][data-community]')].find(
        (found) => found.dataset['community'] === card.key,
      ) ?? null;
    if (anchor === null && card.accountId !== null) {
      // The city does not list it: only your side does.
      anchor = cardOf(card, `${w.panelDoor}?org=${encodeURIComponent(card.accountId)}`);
      if (anchor === null) continue;
      anchor.setAttribute('data-mine-only', '');
      list.append(anchor);
    }
    if (anchor === null) continue;
    // Your part in it: the engine's «Yours», the role filter and the last column read it.
    anchor.dataset['mine'] = card.role;
    const role = anchor.querySelector<HTMLElement>('[data-f="role"]');
    if (role) {
      role.textContent = w.roles[card.role];
      role.removeAttribute('data-empty');
    }
  }
  list.removeAttribute('data-mine-pending');
  changed();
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
