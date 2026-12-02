/**
 * The servers room, in the browser: it reads what the worlds room reads
 * (GET /api/admin/worlds, which only an Oracle passes), groups the worlds
 * by server (lib/servers.ts) and draws either every server as a card or,
 * with `?s=<server>`, one server and the worlds on it. The search box
 * filters whatever is drawn. Text is only ever set as text.
 */
import type { ServersWords } from '../i18n/servers';
import { serverCards, serverSearch, type ServerCard, type ServerWorld } from '../lib/servers';
import type { MachineSummary, WorldRow } from '../lib/worlds';

interface Answer {
  readonly machines: readonly MachineSummary[];
  readonly rows: readonly WorldRow[];
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function line(label: string, value: string): HTMLElement {
  const row = el('div', 'srv-dato');
  row.append(el('dt', '', label), el('dd', '', value));
  return row;
}

function serverCard(card: ServerCard, w: ServersWords): HTMLElement {
  const link = el('a', 'tarjeta srv');
  link.href = `?s=${encodeURIComponent(card.id)}`;
  link.dataset.search = serverSearch(card);
  link.dataset.metric = 'servers-open';
  const body = el('div', 'cuerpo');
  const state = el('p', 'srv-estado', w.state[card.state]);
  state.dataset.state = card.state;
  const facts = el('dl', 'srv-datos');
  facts.append(
    line(w.worlds, String(card.worlds.length)),
    line(w.people, String(card.people)),
    line(w.engine, card.engines.length > 0 ? card.engines.join(', ') : w.engineUnknown),
  );
  body.append(state, el('h3', '', card.id), facts);
  if (card.state === 'hand') body.append(el('p', 'small texto-2 srv-nota', w.handNote));
  if (card.reason !== null) body.append(el('p', 'small texto-2 srv-nota', card.reason));
  link.append(body);
  return link;
}

function worldCard(world: ServerWorld, w: ServersWords): HTMLElement {
  const card = el('article', 'tarjeta srv');
  card.dataset.search = `${world.id} ${world.title} ${world.domain}`.toLowerCase();
  const body = el('div', 'cuerpo');
  const state = el('p', 'srv-estado', w.status[world.status]);
  state.dataset.state = world.status === 'running' ? 'open' : 'closed';
  const facts = el('dl', 'srv-datos');
  facts.append(line(w.people, world.people === null ? w.engineUnknown : String(world.people)));
  const enter = el('a', 'srv-enlace', w.open);
  enter.href = `https://${world.domain}/`;
  enter.target = '_blank';
  enter.rel = 'noopener';
  enter.dataset.metric = 'servers-world-open';
  body.append(
    state,
    el('h3', '', world.title),
    el('p', 'small texto-2', world.domain),
    facts,
    enter,
  );
  card.append(body);
  return card;
}

export function startServersRoom(): void {
  const room = document.querySelector<HTMLElement>('[data-servers-room]');
  const grid = document.getElementById('servers');
  const box = document.getElementById('q');
  const wordsNode = document.querySelector('[data-servers-words]');
  if (!room || !grid || !(box instanceof HTMLInputElement) || !wordsNode) return;
  const w = JSON.parse(wordsNode.textContent ?? '{}') as ServersWords;
  const note = room.querySelector<HTMLElement>('[data-servers-note]');
  const none = room.querySelector<HTMLElement>('[data-servers-none]');
  const say = (text: string | null): void => {
    if (!note) return;
    note.hidden = text === null;
    note.textContent = text ?? '';
  };

  const apply = (): void => {
    const q = box.value.trim().toLowerCase();
    let shown = 0;
    grid.querySelectorAll<HTMLElement>('[data-search]').forEach((card) => {
      const ok = !q || (card.dataset.search ?? '').includes(q);
      card.hidden = !ok;
      if (ok) shown += 1;
    });
    if (none) none.hidden = shown > 0 || grid.childElementCount === 0;
  };
  box.addEventListener('input', apply);
  box.form?.addEventListener('submit', (event) => {
    event.preventDefault();
    apply();
  });

  const views = room.querySelector('[data-view-switch]');
  views?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-view]') : null;
    if (!button) return;
    grid.dataset.view = button.getAttribute('data-view') ?? 'grid';
    views.querySelectorAll('[data-view]').forEach((other) => {
      other.setAttribute('aria-pressed', String(other === button));
    });
  });

  const draw = (cards: readonly ServerCard[]): void => {
    const chosen = new URLSearchParams(location.search).get('s');
    const one = chosen === null ? undefined : cards.find((card) => card.id === chosen);
    const head = room.querySelector<HTMLElement>('[data-servers-one]');
    grid.replaceChildren();
    if (one === undefined) {
      grid.append(...cards.map((card) => serverCard(card, w)));
    } else {
      const title = document.querySelector('h1');
      if (title) title.textContent = one.id;
      const intro = document.querySelector('.cabecera .intro');
      if (intro) {
        intro.textContent = [w.state[one.state], one.state === 'hand' ? w.handNote : w.worldsOf]
          .join(' · ')
          .replace(/\.$/, '');
      }
      if (head) head.hidden = false;
      grid.append(...one.worlds.map((world) => worldCard(world, w)));
      if (one.worlds.length === 0) say(w.noWorlds);
    }
    apply();
  };

  say(w.reading);
  fetch('/api/admin/worlds', {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  })
    .then(async (answer) => {
      if (answer.status === 401 || answer.status === 403) {
        say(w.forbidden);
        return;
      }
      if (!answer.ok) {
        say(w.failed);
        return;
      }
      const body = (await answer.json()) as Answer;
      say(null);
      draw(serverCards(body.machines, body.rows));
    })
    .catch(() => say(w.failed));
}
