/**
 * What a community's cover learns about who looks, once the page is there. It decides nothing: each
 * answer comes from the door that already judges the session.
 *  · the name and the line of the head are marked for the cards' overlay and the editor
 *  · an encounter published from the site that comes before the built one takes its place
 *  · whoever runs the community gets the low balance as a card «For you»
 *  · `?t=<token>` of an open invitation to run THIS community: its card
 *  · the way in goes away for whoever is already in (as the strip under it says)
 */
import { hasCosts, readStatement, warnsLowBalance } from '../../lib/accounts';
import { loadFace } from '../../lib/community-face-client';
import { INVITATION_API } from '../../lib/invitation-client';
import { jsonOf } from '../../lib/json-body';
import { runwayOf } from '../../lib/saldo-view';
import { addItems, refreshList } from '../piezas/lista-cliente';
import { clonarCarta } from './community-carta-client';

interface Front {
  readonly id: string;
  readonly account?: string;
  /** When the built «next encounter» starts, or null without one. */
  readonly next: string | null;
  readonly prefix: string;
  readonly locale: string;
  readonly listId: string;
  readonly text: string;
  readonly encounter: string;
  readonly when: string;
  readonly place: string;
}

interface LiveRow {
  readonly id: string;
  readonly title: string;
  readonly start: string;
  readonly allDay: boolean;
  readonly where: string;
}

async function get(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, { headers: { accept: 'application/json' } });
    return await jsonOf(response);
  } catch {
    return null;
  }
}

/** One of the page's inert cards, first in the list. */
function show(front: Front, card: string, href?: string): void {
  const list = document.getElementById(front.listId);
  const mould = document.querySelector<HTMLTemplateElement>(
    `template[data-cover-card="${CSS.escape(card)}"]`,
  );
  if (!list || !mould || list.querySelector(`:scope > [data-id="${CSS.escape(card)}"]`)) return;
  const made = clonarCarta(mould, card);
  if (!made) return;
  if (href !== undefined) {
    made.querySelector<HTMLElement>('[data-pz-carta]')?.setAttribute('data-href', href);
    made.querySelector('a[data-pz-name]')?.setAttribute('href', href);
  }
  list.prepend(made);
  refreshList(front.listId);
}

async function liveEncounter(front: Front): Promise<void> {
  const body = (await get(`/api/rituals?upcoming=1&comunidad=${encodeURIComponent(front.id)}`)) as {
    rituals?: LiveRow[];
  } | null;
  const at = (start: string): number =>
    Date.parse(start.length === 10 ? `${start}T00:00:00Z` : start);
  const first = [...(body?.rituals ?? [])].sort((a, b) => at(a.start) - at(b.start))[0];
  if (!first || (front.next !== null && at(front.next) <= at(first.start))) return;
  const list = document.getElementById(front.listId);
  const built = list?.querySelector(':scope > [data-id^="encounter-"]');
  const date = new Date(at(first.start));
  const say = (options: Intl.DateTimeFormatOptions): string =>
    new Intl.DateTimeFormat(front.locale, { ...options, timeZone: 'UTC' }).format(date);
  const day = say({ day: 'numeric', month: 'short' });
  const when = first.allDay ? day : `${day} · ${say({ hour: '2-digit', minute: '2-digit' })} UTC`;
  addItems(front.listId, [
    {
      id: `live-${first.id}`,
      name: first.title,
      href: `${front.prefix}/rituals/${first.id}/`,
      text: front.text,
      top: first.where ? [{ icono: 'map-pin', etiqueta: front.place, lectura: first.where }] : [],
      bottom: [{ icono: 'calendar-blank', etiqueta: front.when, valor: day, lectura: when }],
      cells: {
        kind: front.encounter,
        when: { text: when, sort: date.getTime() },
        place: first.where,
      },
      filters: ['encounter'],
    },
  ]);
  const added = list?.querySelector(`:scope > [data-id="${CSS.escape(`live-${first.id}`)}"]`);
  if (!list || !added) return;
  if (built) built.replaceWith(added);
  else {
    const join = list.querySelector(':scope > [data-id="join"]');
    if (join) join.after(added);
    else list.prepend(added);
  }
  refreshList(front.listId);
}

/** The panel's own rule: something costs, and nothing or at most three days are left. */
async function lowBalance(front: Front): Promise<void> {
  if (front.account === undefined || (await loadFace(fetch, front.id)) === null) return;
  const statement = readStatement(
    await get(`/api/saldo/statement?cuenta=${encodeURIComponent(front.account)}&rango=30d`),
  );
  if (statement === null || !hasCosts(statement)) return;
  const runway = runwayOf(statement.balanceCents, statement.pace);
  const ends = runway?.kind === 'empty' || (runway?.kind === 'days' && runway.days <= 3);
  if (ends || warnsLowBalance(statement)) show(front, 'low-balance');
}

async function invitation(front: Front): Promise<void> {
  const token = new URLSearchParams(location.search).get('t');
  if (token === null) return;
  const body = (await get(`${INVITATION_API}?token=${encodeURIComponent(token)}`)) as {
    invitation?: { communityId?: string; state?: string };
  } | null;
  if (body?.invitation?.communityId !== front.id || body.invitation.state !== 'open') return;
  show(front, 'run', `${front.prefix}/invitacion/?t=${encodeURIComponent(token)}`);
}

/** The card that asks to enter stands while the strip under it still offers it. */
function followStrip(front: Front): void {
  const strip = document.querySelector<HTMLElement>('[data-claim-strip]');
  const card = document
    .getElementById(front.listId)
    ?.querySelector<HTMLElement>(':scope > [data-id="join"]');
  const now = document.querySelector<HTMLElement>('[data-cover-join-now]');
  if (!strip || !card) return;
  const place = document.createComment('join');
  const sync = (): void => {
    const sent = strip.querySelector<HTMLElement>('[data-claim-face="sent"]')?.hidden === false;
    const gone = strip.hidden || sent;
    if (now) now.hidden = gone;
    if (gone && card.isConnected) card.replaceWith(place);
    else if (!gone && place.isConnected) place.replaceWith(card);
    else return;
    refreshList(front.listId);
  };
  new MutationObserver(sync).observe(strip, {
    attributes: true,
    attributeFilter: ['hidden'],
    subtree: true,
  });
  sync();
}

/** Older menus and bookmarks point at the cover's people and encounters: each has its own page. */
function sections(root: HTMLElement): void {
  const sync = (): void => {
    if (location.hash === '#encuentros')
      location.replace(root.dataset['calendar'] ?? location.pathname);
    if (location.hash === '#miembros')
      location.replace(root.dataset['members'] ?? location.pathname);
  };
  sync();
  window.addEventListener('hashchange', sync);
}

function mount(root: HTMLElement): void {
  const front = JSON.parse(root.dataset['cover'] ?? '{}') as Front;
  const view = root.querySelector<HTMLElement>('[data-cover-view]');
  const title = view?.querySelector<HTMLElement>('.cab-ficha-nombre h1');
  const line = view?.querySelector<HTMLElement>('[data-cab-phrase]');
  if (title) {
    title.dataset['card'] = 'name';
    title.dataset['communityField'] = 'name';
  }
  if (line) {
    line.dataset['card'] = 'does';
    line.dataset['cardLang'] = root.dataset['langDoes'] ?? 'en';
  }
  sections(root);
  followStrip(front);
  void liveEncounter(front);
  void invitation(front);
  const html = document.documentElement;
  let asked = false;
  const signedIn = (): void => {
    if (asked || html.dataset['session'] !== 'in') return;
    asked = true;
    void lowBalance(front);
  };
  signedIn();
  new MutationObserver(signedIn).observe(html, {
    attributes: true,
    attributeFilter: ['data-session'],
  });
}

const root = document.querySelector<HTMLElement>('[data-cover]');
if (root) mount(root);
