/**
 * The cards' overlay, one script for every page that draws a community
 * (house community cards, 2026-12-01). The house keeps cards in the till —
 * edits of a register community, or whole communities the register lacks —
 * and they must show at once, without a new build. On load this fetches the
 * published cards (GET /api/community-cards, public, cached a minute) and
 * rewrites, where the markup says so with `data-card`, the name, kind,
 * summary, places and links — and, since the communities edit their own face,
 * the sentence on what each does and the logo it uploaded; the monogram of a community without a picture
 * follows its name. On the index it also adds a card for each community only
 * the till has, keeps the place filters in step and tells the index's search
 * (`communities:changed`) to look again.
 *
 * Nothing here is trusted: the answer goes through readOverlayCards, text is
 * only ever set as text, and a link is only ever an https address. If the
 * fetch fails, the page stays as it was built. No framework.
 *
 * The pure part (reading, which text goes where) is lib/community-overlay.ts.
 */

import { PLACE_IDS, monogram } from '../../lib/communities';
import {
  cardDoes,
  cardPlaceShort,
  cardPlacesLine,
  cardSearchText,
  cardText,
  readOverlayCards,
  type OverlayCard,
} from '../../lib/community-overlay';

const CARDS_API = '/api/community-cards';

interface Mount {
  readonly locale: string;
  readonly prefix: string;
  /** A community's own page: its id. Absent on the index. */
  readonly community: string | undefined;
}

/** Every element marked `data-card="field"` inside the scope, the scope itself included. */
function marked(scope: ParentNode, field: string): readonly HTMLElement[] {
  const found = Array.from(scope.querySelectorAll<HTMLElement>(`[data-card="${field}"]`));
  if (scope instanceof HTMLElement && scope.dataset['card'] === field) found.unshift(scope);
  return found;
}

function setLinks(box: HTMLElement, links: OverlayCard['links']): void {
  box.replaceChildren(
    ...links.map(({ label, href }) => {
      const link = document.createElement('a');
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.dataset['metric'] = 'community-link';
      link.textContent = label;
      return link;
    }),
  );
  box.hidden = links.length === 0;
}

/** The sentence on what a community does: set and shown when the card has one for this language. */
function setDoes(el: HTMLElement, card: OverlayCard): void {
  const text = cardDoes(card.does, el.dataset['cardLang'], el.textContent ?? '');
  if (text === undefined) return;
  el.textContent = text;
  el.hidden = false;
}

/** The sphere (or any square) marked `logo`: the uploaded picture instead of what it drew, on the dark ground. */
function setLogo(el: HTMLElement, card: OverlayCard): void {
  if (card.logo === null) return;
  const picture = document.createElement('img');
  picture.src = card.logo;
  picture.alt = card.name;
  picture.width = 256;
  picture.height = 256;
  picture.decoding = 'async';
  // What it drew (picture, scene, monogram, 3D mark) gives way; the shading stays.
  for (const old of Array.from(el.children)) {
    if (old instanceof HTMLImageElement || old.classList.contains('arte') || old.tagName === 'B') {
      old.remove();
    }
  }
  el.prepend(picture);
  el.classList.add('con-logo');
  el.classList.remove('logo-claro');
}

/** Writes a card over what the scope draws of that community. */
function apply(card: OverlayCard, scope: ParentNode, mount: Mount): void {
  for (const el of marked(scope, 'name')) el.textContent = card.name;
  for (const el of marked(scope, 'monogram')) el.textContent = monogram(card.name);
  for (const el of marked(scope, 'kind')) {
    const text = cardText(card.kind, el.dataset['cardLang']);
    if (text !== undefined) el.textContent = text;
  }
  for (const el of marked(scope, 'summary')) {
    const text = cardText(card.summary, el.dataset['cardLang']);
    if (text !== undefined) el.textContent = text;
  }
  for (const el of marked(scope, 'does')) setDoes(el, card);
  for (const el of marked(scope, 'logo')) setLogo(el, card);
  for (const el of marked(scope, 'places')) el.textContent = cardPlacesLine(card, mount.locale);
  for (const el of marked(scope, 'links')) setLinks(el, card.links);
}

/** A community's own page: the card of that community over the whole page. */
function overlayPage(card: OverlayCard, mount: Mount): void {
  const before = marked(document, 'name')[0]?.textContent ?? '';
  apply(card, document, mount);
  // The tab's title says the name too (a prefix the layout adds stays).
  if (before !== '') document.title = document.title.replace(before, () => card.name);
}

/** The card for a community only the till has: a clone of the template the index carries. */
function newCard(card: OverlayCard, mount: Mount): HTMLElement | null {
  const template = document.querySelector<HTMLTemplateElement>('template[data-born-card]');
  const clone = template?.content.firstElementChild?.cloneNode(true);
  if (!(clone instanceof HTMLAnchorElement)) return null;
  clone.href = `${mount.prefix}/communities/${card.id}/`;
  clone.dataset['community'] = card.id;
  return clone;
}

/** Puts a new card in the grid where its name sorts, as the index sorts (by name, Spanish rules). */
function place(grid: HTMLElement, created: HTMLElement, name: string): void {
  const next = Array.from(grid.querySelectorAll<HTMLElement>('[data-community]')).find(
    (other) =>
      (other.querySelector('[data-card="name"]')?.textContent ?? '').localeCompare(name, 'es') > 0,
  );
  grid.insertBefore(created, next ?? null);
}

/** The place chips follow the cards on the page: counts, new places, places no card has now. */
function syncFilters(grid: HTMLElement, mount: Mount): void {
  const filters = document.querySelector<HTMLElement>('[data-filters]');
  if (filters === null) return;
  const cards = Array.from(grid.querySelectorAll<HTMLElement>('[data-community]'));
  const counts = new Map<string, number>();
  for (const el of cards) {
    for (const id of (el.dataset['places'] ?? '').split(' ')) {
      if (id !== '') counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  const chipOf = (id: string): HTMLButtonElement | null =>
    filters.querySelector<HTMLButtonElement>(`[data-place="${id}"]`);
  const label = (chip: HTMLElement, n: number): void => {
    chip.textContent = `${chip.dataset['label'] ?? ''} · ${n}`;
  };
  const all = chipOf('');
  if (all !== null) label(all, cards.length);
  let removedPressed = false;
  for (const id of PLACE_IDS) {
    const n = counts.get(id) ?? 0;
    let chip = chipOf(id);
    if (n === 0) {
      removedPressed ||= chip?.getAttribute('aria-pressed') === 'true';
      chip?.remove();
      continue;
    }
    if (chip === null) {
      chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset['place'] = id;
      chip.dataset['label'] = cardPlaceShort(id, mount.locale);
      chip.dataset['metric'] = 'communities-filter';
      chip.setAttribute('aria-pressed', 'false');
      // In the order of the places: before the first chip of a later place.
      const later = PLACE_IDS.slice(PLACE_IDS.indexOf(id) + 1)
        .map(chipOf)
        .find((other) => other !== null);
      filters.insertBefore(chip, later ?? null);
    }
    label(chip, n);
  }
  // A filter whose chip went away would leave an empty list: back to «all».
  if (removedPressed) all?.click();
}

/** The index: each card over its community's, and a new card for each community only the till has. */
function overlayIndex(cards: readonly OverlayCard[], mount: Mount): void {
  const grid = document.getElementById('communities');
  if (grid === null) return;
  for (const card of cards) {
    const own = Array.from(document.querySelectorAll<HTMLElement>('[data-community]')).filter(
      (el) => el.dataset['community'] === card.id,
    );
    if (own.length === 0) {
      const created = newCard(card, mount);
      if (created === null) continue;
      apply(card, created, mount);
      created.dataset['places'] = card.places.join(' ');
      created.dataset['search'] = cardSearchText(card, mount.locale);
      place(grid, created, card.name);
      continue;
    }
    for (const el of own) {
      apply(card, el, mount);
      if (el.dataset['search'] !== undefined) {
        el.dataset['places'] = card.places.join(' ');
        el.dataset['search'] = `${el.dataset['search']} ${cardSearchText(card, mount.locale)}`;
      }
    }
  }
  syncFilters(grid, mount);
  document.dispatchEvent(new CustomEvent('communities:changed'));
}

async function run(): Promise<void> {
  const root = document.querySelector<HTMLElement>('[data-community-overlay]');
  if (root === null) return;
  const mount: Mount = {
    locale: root.dataset['locale'] ?? 'en',
    prefix: root.dataset['prefix'] ?? '',
    community: root.dataset['overlayCommunity'],
  };
  let json: unknown;
  try {
    const response = await fetch(CARDS_API, { headers: { accept: 'application/json' } });
    if (!response.ok) return;
    json = await response.json();
  } catch {
    return; // The page stays as it was built.
  }
  const cards = readOverlayCards(json);
  if (mount.community === undefined) {
    overlayIndex(cards, mount);
    return;
  }
  const own = cards.find((card) => card.id === mount.community);
  if (own !== undefined) overlayPage(own, mount);
}

void run();
